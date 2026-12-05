"""
Paiements par Jèko, avec un faux Jèko : aucun appel réseau, de fausses clés.
Contrat suivi : https://developer.jeko.africa (demandes de paiement « redirect »,
montants en centimes, webhook signé HMAC-SHA256, statut relu par GET).
"""
import hashlib
import hmac
import io
import json
import urllib.error
from datetime import timedelta
from unittest import mock

from django.core.exceptions import ImproperlyConfigured
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from tests.base_testcase import BaseTestCase
from tests.feature.test_correctifs_audit_production import ENV_PRODUCTION
from tests.support.factories import creer_compte, creer_decouverte
from tests.support.scenarios import DossierTestCase
from transaction.models import PaiementDeclaration, ReferencePaiement
from transaction.models.transaction import Transaction
from transaction.paiement import verifier_paiements_en_attente

URL_PAIEMENTS = '/api/v1/transaction/paiements/'
URL_WEBHOOK = '/api/v1/transaction/webhook/jeko/'
URL_VERIFIER = '/api/v1/transaction/verifier-paiement/'
SECRET = 'secret-webhook-de-test'
MAGASIN = '01a0b1c2-d3e4-7f89-a0b1-c2d3e4f5a6b7'

JEKO_DE_TEST = override_settings(
    PAIEMENT_MODE='jeko', JEKO_API_URL='https://jeko.test/partner_api', JEKO_API_KEY='cle-de-test',
    JEKO_API_KEY_ID='id-de-test', JEKO_STORE_ID=MAGASIN, JEKO_WEBHOOK_SECRET=SECRET,
    SITE_URL='https://klata.test',
)


class _Reponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()


class FauxJeko:
    """Remplace urlopen : garde les demandes créées et répond comme l'API partenaire."""

    def __init__(self):
        self.demandes = {}
        self.appels = []
        self.erreur_creation = None

    def __call__(self, requete, timeout=None):
        self.appels.append(requete)
        assert requete.full_url.startswith('https://jeko.test/partner_api/'), requete.full_url
        chemin = requete.full_url.removeprefix('https://jeko.test/partner_api/')
        if requete.get_method() == 'POST' and chemin == 'payment_requests':
            if self.erreur_creation:
                code, identifiant = self.erreur_creation
                corps = json.dumps({'error': {'id': identifiant, 'message': 'refus'}}).encode()
                raise urllib.error.HTTPError(requete.full_url, code, 'refus', {}, io.BytesIO(corps))
            corps = json.loads(requete.data)
            identifiant = f"pr-{len(self.demandes) + 1}"
            self.demandes[identifiant] = {
                'id': identifiant, 'storeId': corps['storeId'], 'reference': corps['reference'],
                'type': 'redirect', 'paymentMethod': corps['paymentDetails']['data']['paymentMethod'],
                'status': 'pending', 'redirectUrl': f'https://pay.jeko.test/{identifiant}',
                '_centimes': corps['amountCents'], '_corps': corps,
            }
            return _Reponse(json.dumps(self.public(identifiant)).encode())
        if requete.get_method() == 'GET' and chemin.startswith('payment_requests/'):
            identifiant = chemin.split('/', 1)[1]
            if identifiant not in self.demandes:
                raise urllib.error.HTTPError(requete.full_url, 404, 'absent', {}, io.BytesIO(b'{}'))
            return _Reponse(json.dumps(self.public(identifiant)).encode())
        raise AssertionError(f"Appel inattendu : {requete.get_method()} {chemin}")

    def public(self, identifiant):
        demande = {k: v for k, v in self.demandes[identifiant].items() if not k.startswith('_')}
        if demande['status'] == 'success':
            demande['transaction'] = {
                'id': f'txn-{identifiant}', 'amount': {'amount': self.demandes[identifiant]['_centimes'], 'currency': 'XOF'},
                'fees': {'amount': 100, 'currency': 'XOF'}, 'status': 'success', 'counterpartLabel': 'Payeur',
                'counterpartIdentifier': '+2250700000000', 'description': '', 'executedAt': '2026-10-29 18:00:00',
            }
        return demande

    def conclure(self, identifiant, statut, centimes=None):
        self.demandes[identifiant]['status'] = statut
        if centimes is not None:
            self.demandes[identifiant]['_centimes'] = centimes

    @property
    def creations(self):
        return [a for a in self.appels if a.get_method() == 'POST']


def notifier(identifiant, reference='', evenement='TRANSACTION_COMPLETED', type_transaction='payment', secret=SECRET):
    """Webhook tel que Jèko l'envoie : corps signé, type d'événement en en-tête."""
    corps = json.dumps({
        'id': f'txn-{identifiant}', 'amount': {'amount': 999999, 'currency': 'XOF'}, 'status': 'success',
        'transactionType': type_transaction, 'storeId': MAGASIN,
        'transactionDetails': {'id': identifiant, 'reference': reference},
    }).encode()
    signature = hmac.new(secret.encode(), corps, hashlib.sha256).hexdigest()
    return APIClient().post(URL_WEBHOOK, corps, content_type='application/json',
                            HTTP_JEKO_SIGNATURE=signature, HTTP_JEKO_EVENT=evenement)


class JekoTestCase(BaseTestCase):

    def setUp(self):
        self.jeko = FauxJeko()
        patch = mock.patch('transaction.jeko.urllib.request.urlopen', self.jeko)
        patch.start()
        self.addCleanup(patch.stop)


@JEKO_DE_TEST
class FraisAnnonceJekoTestCase(JekoTestCase):
    """Frais d'annonce de 100 FCFA : le premier vrai essai se fera sur ce parcours."""

    def setUp(self):
        super().setUp()
        self.inventeur = creer_compte()
        self.client = self.client_pour(self.inventeur)
        self.decouverte = creer_decouverte(self.inventeur, frais_payes=False)
        self.paiement_id = self.client.post(
            URL_PAIEMENTS, {'declarations': [self.decouverte.pk]}, format='json').json()['id']

    def initier(self, moyen='wave'):
        donnees = {'moyen': moyen} if moyen is not None else {}
        return self.client.post(f'{URL_PAIEMENTS}{self.paiement_id}/initier_paiement/', donnees, format='json')

    def test_demande_envoyee_a_jeko(self):
        reponse = self.initier('wave')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.json()['lien_paiement'], 'https://pay.jeko.test/pr-1')

        requete = self.jeko.creations[0]
        self.assertEqual(requete.get_header('X-api-key'), 'cle-de-test')
        self.assertEqual(requete.get_header('X-api-key-id'), 'id-de-test')
        corps = json.loads(requete.data)
        reference = reponse.json()['reference']
        self.assertEqual(corps['amountCents'], 10000)  # 100 FCFA
        self.assertEqual(corps['currency'], 'XOF')
        self.assertEqual(corps['storeId'], MAGASIN)
        self.assertEqual(corps['reference'], reference)
        self.assertEqual(corps['paymentDetails']['type'], 'redirect')
        donnees = corps['paymentDetails']['data']
        self.assertEqual(donnees['paymentMethod'], 'wave')
        self.assertEqual(donnees['successUrl'], f'https://klata.test/espace?paiement=ok&reference={reference}')
        self.assertEqual(donnees['errorUrl'], f'https://klata.test/espace?paiement=echec&reference={reference}')

        ref = ReferencePaiement.objects.get(reference=reference)
        self.assertEqual((ref.id_prestataire, ref.moyen, ref.statut), ('pr-1', 'wave', 'en_attente'))

    def test_moyen_obligatoire_et_connu(self):
        self.assertEqual(self.initier(None).status_code, 400)
        reponse = self.initier('paypal')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('Wave', reponse.json()['erreur'])
        self.assertEqual(self.jeko.appels, [])

    def test_double_clic_meme_operateur_meme_lien(self):
        premier = self.initier('orange').json()
        self.assertEqual(self.initier('orange').json()['lien_paiement'], premier['lien_paiement'])
        self.assertEqual(len(self.jeko.creations), 1)
        # Autre opérateur : nouvelle demande (chaque lien mène à un opérateur)
        self.assertNotEqual(self.initier('mtn').json()['lien_paiement'], premier['lien_paiement'])
        self.assertEqual(len(self.jeko.creations), 2)

    def test_refus_de_jeko_a_la_creation(self):
        self.jeko.erreur_creation = (400, 'monthly_collection_limit_exceeded')
        reponse = self.initier()
        self.assertEqual(reponse.status_code, 503)
        self.assertIn('momentanément indisponible', reponse.json()['erreur'])
        self.assertFalse(ReferencePaiement.objects.exists())

    def test_nouvel_essai_apres_refus_reprend_le_paiement(self):
        self.jeko.erreur_creation = (422, 'validation_error')
        self.assertEqual(self.initier().status_code, 503)
        self.jeko.erreur_creation = None
        # Le site recrée le paiement des mêmes annonces : le paiement en attente est repris
        reponse = self.client.post(URL_PAIEMENTS, {'declarations': [self.decouverte.pk]}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.json()['id'], self.paiement_id)
        self.assertEqual(self.initier().status_code, 200)
        self.assertEqual(PaiementDeclaration.objects.count(), 1)

    def test_annonce_deja_dans_un_autre_paiement(self):
        autre = creer_decouverte(self.inventeur, frais_payes=False)
        reponse = self.client.post(URL_PAIEMENTS, {'declarations': [self.decouverte.pk, autre.pk]}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('autre paiement en cours', reponse.json()['erreur'])

    def test_webhook_signe_puis_statut_relu(self):
        reference = self.initier().json()['reference']
        self.jeko.conclure('pr-1', 'success')
        reponse = notifier('pr-1', reference)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.decouverte.refresh_from_db()
        self.assertTrue(self.decouverte.frais_payes)
        self.assertEqual(PaiementDeclaration.objects.get().statut, 'paye')
        # Jèko renvoie la même notification : sans effet
        self.assertEqual(notifier('pr-1', reference).status_code, 200)
        self.assertEqual(ReferencePaiement.objects.get().statut, 'reussi')

    def test_le_corps_du_webhook_ne_suffit_pas(self):
        """Le webhook annonce un succès, mais Jèko dit encore « pending » : rien n'est validé."""
        reference = self.initier().json()['reference']
        self.assertEqual(notifier('pr-1', reference).status_code, 200)
        self.decouverte.refresh_from_db()
        self.assertFalse(self.decouverte.frais_payes)

    def test_signature_invalide_ou_secret_absent(self):
        reference = self.initier().json()['reference']
        self.jeko.conclure('pr-1', 'success')
        self.assertEqual(notifier('pr-1', reference, secret='mauvais').status_code, 401)
        with override_settings(JEKO_WEBHOOK_SECRET=''):
            self.assertEqual(notifier('pr-1', reference).status_code, 503)
        self.decouverte.refresh_from_db()
        self.assertFalse(self.decouverte.frais_payes)

    def test_paiements_etrangers_et_autres_evenements_acquittes(self):
        """Le webhook global reçoit tout le magasin : 200 sans effet, pour que Jèko ne le désactive pas."""
        self.initier()
        self.jeko.conclure('pr-1', 'success')
        self.assertEqual(notifier('pr-inconnu').status_code, 200)
        self.assertEqual(notifier('pr-1', evenement='ESCROW_HELD').status_code, 200)
        self.assertEqual(notifier('pr-1', type_transaction='transfer').status_code, 200)
        self.decouverte.refresh_from_db()
        self.assertFalse(self.decouverte.frais_payes)

    def test_montant_different_non_valide(self):
        reference = self.initier().json()['reference']
        self.jeko.conclure('pr-1', 'success', centimes=5000)  # 50 FCFA au lieu de 100
        self.assertEqual(notifier('pr-1', reference).status_code, 200)
        self.decouverte.refresh_from_db()
        self.assertFalse(self.decouverte.frais_payes)
        self.assertEqual(ReferencePaiement.objects.get().statut, 'en_attente')

    def test_retour_du_payeur(self):
        reference = self.initier().json()['reference']
        self.assertEqual(self.client.post(URL_VERIFIER, {'reference': reference}).json()['statut'], 'en_attente')
        # Un échec n'envoie pas de webhook : seul le retour (ou la tâche planifiée) le découvre
        self.jeko.conclure('pr-1', 'error')
        self.assertEqual(self.client.post(URL_VERIFIER, {'reference': reference}).json()['statut'], 'echoue')
        self.assertEqual(PaiementDeclaration.objects.get().statut, 'echoue')
        # Seul le payeur peut interroger sa référence
        autre = self.client_pour(creer_compte())
        self.assertEqual(autre.post(URL_VERIFIER, {'reference': reference}).status_code, 404)

    def test_tache_planifiee_rattrape_un_webhook_perdu(self):
        reference = self.initier().json()['reference']
        self.jeko.conclure('pr-1', 'success')
        # Trop récent : on laisse au webhook le temps d'arriver
        self.assertEqual(verifier_paiements_en_attente(), (0, 0))
        plus_tard = timezone.now() + timedelta(minutes=3)
        self.assertEqual(verifier_paiements_en_attente(plus_tard), (1, 1))
        self.assertEqual(ReferencePaiement.objects.get(reference=reference).statut, 'reussi')
        self.decouverte.refresh_from_db()
        self.assertTrue(self.decouverte.frais_payes)


@JEKO_DE_TEST
class RecompenseJekoTestCase(DossierTestCase):
    """Récompense de 3 000 FCFA mise en séquestre après paiement Jèko."""

    def setUp(self):
        super().setUp()
        self.jeko = FauxJeko()
        patch = mock.patch('transaction.jeko.urllib.request.urlopen', self.jeko)
        patch.start()
        self.addCleanup(patch.stop)

    def test_recompense_payee(self):
        reponse = self.client_perdant.post(f'{self.url}initier_sequestre/', {'moyen': 'moov'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        corps = json.loads(self.jeko.creations[0].data)
        self.assertEqual(corps['amountCents'], 300000)  # 3 000 FCFA
        self.assertEqual(corps['paymentDetails']['data']['paymentMethod'], 'moov')

        self.jeko.conclure('pr-1', 'success')
        self.assertEqual(notifier('pr-1', reponse.json()['reference']).status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')
        self.assertTrue(self.transaction.code_retrait)


class ConfigurationJekoTestCase(BaseTestCase):

    def test_production_exige_jeko_complet(self):
        from klata.settings import verifier_config_production
        verifier_config_production(ENV_PRODUCTION)
        with self.assertRaisesMessage(ImproperlyConfigured, 'PAIEMENT_MODE'):
            verifier_config_production({**ENV_PRODUCTION, 'PAIEMENT_MODE': 'simulation'})
        for nom in ('JEKO_API_KEY', 'JEKO_API_KEY_ID', 'JEKO_STORE_ID', 'JEKO_WEBHOOK_SECRET'):
            with self.assertRaisesMessage(ImproperlyConfigured, nom):
                verifier_config_production({k: v for k, v in ENV_PRODUCTION.items() if k != nom})
        with self.assertRaisesMessage(ImproperlyConfigured, 'SITE_URL'):
            verifier_config_production({**ENV_PRODUCTION, 'SITE_URL': 'http://klata.ci'})

    @override_settings(PAIEMENT_MODE='simulation')
    def test_simulation_sans_appel_a_jeko(self):
        inventeur = creer_compte()
        client = self.client_pour(inventeur)
        paiement = client.post(URL_PAIEMENTS, {'declarations': [creer_decouverte(inventeur, frais_payes=False).pk]},
                               format='json').json()
        with mock.patch('transaction.jeko.urllib.request.urlopen') as urlopen:
            reponse = client.post(f'{URL_PAIEMENTS}{paiement["id"]}/initier_paiement/')
        self.assertEqual(reponse.status_code, 200)
        urlopen.assert_not_called()
        self.assertFalse(Transaction.objects.exists())
