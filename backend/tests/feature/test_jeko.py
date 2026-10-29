"""
Intégration Jèko : demande de paiement, webhook signé et suivi des paiements
restés sans nouvelles. L'API Jèko est simulée : Jèko n'a pas d'environnement
de test, aucun test ne doit l'appeler.
"""
import io
import json
import urllib.error
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.test import override_settings
from django.utils import timezone

from tests.support.scenarios import DossierTestCase, notifier_jeko
from transaction import paiement
from transaction.models import ReferencePaiement
from transaction.services import verifier_paiements_en_attente

CONFIG_JEKO = {
    'PAIEMENT_MODE': 'jeko', 'JEKO_API_URL': 'https://api.jeko.test', 'JEKO_API_KEY': 'cle',
    'JEKO_API_KEY_ID': 'id-cle', 'JEKO_STORE_ID': 'magasin', 'SITE_URL': 'https://klata.test',
}


class ReponseJeko(io.BytesIO):
    """Réponse de urlopen, utilisable dans un `with`."""

    def __init__(self, donnees):
        super().__init__(json.dumps(donnees).encode())


def erreur_http(code, identifiant):
    return urllib.error.HTTPError('https://api.jeko.test', code, 'Erreur', {},
                                  io.BytesIO(json.dumps({'id': identifiant}).encode()))


@override_settings(**CONFIG_JEKO)
class DemandePaiementJekoTestCase(DossierTestCase):

    def initier(self, moyen='orange'):
        return self.client_perdant.post(f'{self.url}initier_sequestre/', {'moyen': moyen}, format='json')

    def test_requete_envoyee_a_jeko(self):
        with mock.patch('urllib.request.urlopen', return_value=ReponseJeko(
            {'id': 'pr-1', 'status': 'pending', 'redirectUrl': 'https://pay.jeko.africa/pr/pr-1'}
        )) as appel:
            reponse = self.initier()
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.json()['lien_paiement'], 'https://pay.jeko.africa/pr/pr-1')

        requete = appel.call_args.args[0]
        self.assertEqual(requete.full_url, 'https://api.jeko.test/partner_api/payment_requests')
        self.assertEqual(requete.get_header('X-api-key'), 'cle')
        self.assertEqual(requete.get_header('X-api-key-id'), 'id-cle')
        corps = json.loads(requete.data)
        reference = ReferencePaiement.objects.get()
        self.assertEqual(corps['amountCents'], 500000)  # 5 000 FCFA
        self.assertEqual(corps['currency'], 'XOF')
        self.assertEqual(corps['storeId'], 'magasin')
        self.assertEqual(corps['reference'], reference.reference)
        self.assertEqual(corps['paymentDetails']['type'], 'redirect')
        self.assertEqual(corps['paymentDetails']['data']['paymentMethod'], 'orange')
        self.assertTrue(corps['paymentDetails']['data']['successUrl'].startswith('https://klata.test/espace/paiements?'))
        self.assertEqual(reference.identifiant_prestataire, 'pr-1')
        self.assertEqual(reference.moyen, 'orange')

    def test_moyen_inconnu_refuse(self):
        with mock.patch('urllib.request.urlopen') as appel:
            reponse = self.initier(moyen='carte')
        self.assertEqual(reponse.status_code, 400)
        appel.assert_not_called()

    def test_jeko_indisponible(self):
        with mock.patch('urllib.request.urlopen', side_effect=erreur_http(403, 'business_not_enabled_for_api_access')):
            reponse = self.initier()
        self.assertEqual(reponse.status_code, 503)
        self.assertEqual(ReferencePaiement.objects.count(), 0)

    def test_autre_moyen_nouveau_lien(self):
        reponses = [ReponseJeko({'id': f'pr-{i}', 'redirectUrl': f'https://pay.jeko.africa/pr/{i}'}) for i in (1, 2)]
        with mock.patch('urllib.request.urlopen', side_effect=reponses):
            wave = self.initier('wave').json()['lien_paiement']
            # Double clic : même lien, sans nouvel appel
            self.assertEqual(self.initier('wave').json()['lien_paiement'], wave)
            orange = self.initier('orange').json()['lien_paiement']
        self.assertNotEqual(wave, orange)

    def test_montant_en_centimes(self):
        self.assertEqual(paiement.en_centimes(Decimal('100.00')), 10000)
        with self.assertRaises(paiement.ErreurPaiement):
            paiement.en_centimes(Decimal('100.50'))


class WebhookJekoTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.transaction.refresh_from_db()
        self.reference = self.transaction.reference_paiement

    def test_paiement_confirme(self):
        self.assertEqual(notifier_jeko(self.reference).status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_signature_sur_un_autre_corps_refusee(self):
        reponse = notifier_jeko(self.reference, secret='autre-secret')
        self.assertEqual(reponse.status_code, 401)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_attente')

    def test_autres_evenements_ignores(self):
        for reponse in (notifier_jeko(self.reference, evenement='ESCROW_HELD'),
                        notifier_jeko(self.reference, type_transaction='transfer')):
            self.assertEqual(reponse.status_code, 200)
            self.assertEqual(reponse.json()['message'], 'Événement ignoré')
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_attente')

    def test_trois_livraisons_un_seul_effet(self):
        for _ in range(3):
            self.assertEqual(notifier_jeko(self.reference).status_code, 200)
        self.assertEqual(ReferencePaiement.objects.get().statut, 'reussi')

    def test_reconnu_par_l_identifiant_jeko(self):
        ReferencePaiement.objects.filter(reference=self.reference).update(identifiant_prestataire=f'pr-{self.reference}')
        # Corps sans `reference` : la demande est retrouvée par son identifiant chez Jèko
        self.assertEqual(notifier_jeko(self.reference, avec_reference=False).status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')


@override_settings(**CONFIG_JEKO)
class SuiviPaiementsJekoTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        with mock.patch('urllib.request.urlopen', return_value=ReponseJeko(
            {'id': 'pr-1', 'redirectUrl': 'https://pay.jeko.africa/pr/pr-1'}
        )):
            self.client_perdant.post(f'{self.url}initier_sequestre/', {'moyen': 'wave'}, format='json')
        self.plus_tard = timezone.now() + timedelta(minutes=10)

    def suivre(self, **reponse):
        with mock.patch('urllib.request.urlopen', return_value=ReponseJeko({'id': 'pr-1', **reponse})) as appel:
            tranches = verifier_paiements_en_attente(self.plus_tard)
        return tranches, appel

    def test_succes_applique(self):
        tranches, appel = self.suivre(status='success', transaction={'amount': {'amount': 500000, 'currency': 'XOF'}})
        self.assertEqual(tranches, 1)
        self.assertEqual(appel.call_args.args[0].full_url, 'https://api.jeko.test/partner_api/payment_requests/pr-1')
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_echec_signale(self):
        # Un paiement échoué n'envoie pas de webhook : seul ce passage le détecte
        self.assertEqual(self.suivre(status='error', errorReason='insufficient_balance')[0], 1)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'echoue')

    def test_en_cours_laisse_en_attente(self):
        self.assertEqual(self.suivre(status='pending')[0], 0)
        self.assertEqual(ReferencePaiement.objects.get().statut, 'en_attente')

    def test_paiement_trop_recent_ou_trop_ancien_non_interroge(self):
        with mock.patch('urllib.request.urlopen') as appel:
            verifier_paiements_en_attente(timezone.now())
            verifier_paiements_en_attente(timezone.now() + timedelta(days=3))
        appel.assert_not_called()

    def test_jeko_injoignable(self):
        with mock.patch('urllib.request.urlopen', side_effect=urllib.error.URLError('panne')):
            self.assertEqual(verifier_paiements_en_attente(self.plus_tard), 0)
        self.assertEqual(ReferencePaiement.objects.get().statut, 'en_attente')

    @override_settings(PAIEMENT_MODE='simulation')
    def test_rien_en_simulation(self):
        with mock.patch('urllib.request.urlopen') as appel:
            self.assertEqual(verifier_paiements_en_attente(self.plus_tard), 0)
        appel.assert_not_called()
