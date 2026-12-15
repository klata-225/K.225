"""
Lot « métier et confiance » : délai de réponse de l'inventeur, pièces oubliées,
pourboire, recherche tolérante, identité vérifiée avant versement, photo au dépôt.
"""
from datetime import timedelta
from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone

from commissariat.models import Depot
from compte.models import Compte
from document.models import DeclarationDecouverte, DeclarationPerte
from notification.models.notification import Notification
from tests.feature.test_correctifs_audit import BASE, deposer
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction import portefeuille, services
from transaction.models import Retrait
from transaction.models.transaction import Transaction

def png():
    """Petite image PNG valide."""
    import io

    from PIL import Image
    tampon = io.BytesIO()
    Image.new('RGB', (4, 4), 'white').save(tampon, format='PNG')
    return tampon.getvalue()


def donner_piece_identite(compte, verifiee=False):
    Compte.objects.filter(pk=compte.pk).update(
        piece_identite_recto='pieces_identite/recto.png',
        piece_identite_verso='pieces_identite/verso.png',
        identite_verifiee=verifiee,
    )
    compte.refresh_from_db()


class ReponseAccesTestCase(DossierTestCase):
    """Sans réponse de l'inventeur : relance à 24 h, demande libérée à 48 h."""

    def setUp(self):
        super().setUp()
        # Nouvelle demande, sans réponse
        self.autre = creer_compte()
        decouverte = creer_decouverte(self.inventeur, numero_document='CI-555')
        perte = creer_perte(self.autre, numero_document='CI-555')
        self.client_pour(self.autre).post('/api/v1/transaction/transactions/reclamer/', {
            'decouverte': decouverte.pk, 'declaration_perte': perte.pk,
        }, format='json')
        self.demande = Transaction.objects.get(perdant=self.autre)

    def vieillir(self, heures):
        Transaction.objects.filter(pk=self.demande.pk).update(created_at=timezone.now() - timedelta(hours=heures))

    def test_relance_unique_puis_liberation(self):
        self.vieillir(25)
        self.assertEqual(services.traiter_reponses_acces(), (1, 0))
        self.assertEqual(services.traiter_reponses_acces(), (0, 0))
        self.vieillir(49)
        self.assertEqual(services.traiter_reponses_acces(), (0, 1))
        self.demande.refresh_from_db()
        self.assertFalse(self.demande.active)
        self.assertEqual(DeclarationPerte.objects.get(perdant=self.autre).statut, 'en_recherche')
        self.assertTrue(Notification.objects.filter(destinataire=self.autre, titre="Demande sans réponse").exists())

    def test_demande_recente_intacte(self):
        self.vieillir(2)
        self.assertEqual(services.traiter_reponses_acces(), (0, 0))


class PiecesOublieesTestCase(DossierTestCase):

    def test_annonce_jamais_reclamee_close(self):
        decouverte = creer_decouverte(creer_compte(), numero_document='CI-OUBLI')
        DeclarationDecouverte.objects.filter(pk=decouverte.pk).update(created_at=timezone.now() - timedelta(days=200))
        closes = services.traiter_pieces_oubliees()
        self.assertEqual(closes, 1)
        decouverte.refresh_from_db()
        self.assertEqual(decouverte.statut, 'cloture')
        self.assertIsNotNone(decouverte.expiree_le)

    def test_annonce_en_cours_de_dossier_gardee(self):
        # La pièce du dossier de test est réservée (accès accordé) : elle n'est pas close
        DeclarationDecouverte.objects.update(created_at=timezone.now() - timedelta(days=200))
        self.assertEqual(services.traiter_pieces_oubliees(), 0)

    def test_piece_jamais_retiree_reste_en_garde_sans_versement(self):
        # Rien n'est versé sans restitution : la pièce attend son propriétaire
        self.payer()
        deposer(self.client_guichet(creer_agent()), self.transaction.code_depot)
        Depot.objects.update(date_depot=timezone.now() - timedelta(days=400))
        self.assertEqual(services.traiter_pieces_oubliees(), 0)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')
        self.assertEqual(Depot.objects.get().statut, 'en_garde')
        self.assertEqual(portefeuille.solde(self.inventeur)['disponible'], Decimal('0'))


class PourboireTestCase(DossierTestCase):

    def test_pourboire_verse_en_entier_a_l_inventeur(self):
        reponse = self.client_perdant.post(f'{self.url}initier_sequestre/', {'pourboire': 1000}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(Decimal(reponse.json()['montant']), 4000)
        self.assertEqual(self.webhook(montant='4000.00').status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')
        # Le pourboire ne change ni la commission ni la part de la police
        self.assertEqual(self.transaction.montant_inventeur, 3500)
        self.assertEqual(self.transaction.commission_klata, 200)
        self.assertEqual(self.transaction.part_police, 300)

    def test_pourboire_modifiable_avant_paiement(self):
        services.appliquer_pourboire(self.transaction, 2000)
        services.appliquer_pourboire(self.transaction, 500)
        self.transaction.refresh_from_db()
        self.assertEqual((self.transaction.montant_recompense, self.transaction.pourboire), (3500, 500))

    @override_settings(POURBOIRE_MAX=5000)
    def test_pourboire_plafonne(self):
        reponse = self.client_perdant.post(f'{self.url}initier_sequestre/', {'pourboire': 9000}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.montant_recompense, 3000)


class RechercheToleranteTestCase(DossierTestCase):
    URL = '/api/v1/document/pertes/rechercher/'

    def setUp(self):
        super().setUp()
        creer_decouverte(creer_compte(), nom_sur_document='Kouame Konan Yao', numero_document='')

    def test_faute_acceptee_avec_le_type(self):
        reponse = self.client_perdant.post(self.URL, {'nom_proprietaire': 'Konan Kouamee Yao', 'type_document': 'cni'},
                                   format='json').json()
        self.assertTrue(reponse['resultats'])
        self.assertTrue(reponse['resultats'][0]['approchant'])

    def test_sans_type_seulement_exact(self):
        reponse = self.client.post(self.URL, {'nom_proprietaire': 'Konan Kouamee Yao'}, format='json').json()
        self.assertEqual(reponse['resultats'], [])

    def test_nom_trop_different_refuse(self):
        reponse = self.client.post(self.URL, {'nom_proprietaire': 'Traore Issa Bakary', 'type_document': 'cni'},
                                   format='json').json()
        self.assertEqual(reponse['resultats'], [])


class IdentiteAvantVersementTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        Transaction.objects.update(statut='libere')

    def test_retrait_sans_piece_refuse(self):
        reponse = self.client_inventeur.post('/api/v1/transaction/retraits/', {
            'montant': '3000', 'operateur': 'wave', 'telephone': '+2250711223344',
        }, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("pièce d'identité", reponse.json()['erreur'])

    def test_versement_apres_verification_seulement(self):
        donner_piece_identite(self.inventeur)
        retrait = portefeuille.demander_retrait(self.inventeur, 2000, 'wave', self.inventeur.telephone)
        admin = creer_compte(is_staff=True)
        with self.assertRaises(portefeuille.ErreurRetrait):
            portefeuille.marquer_paye(retrait, admin)
        Compte.objects.filter(pk=self.inventeur.pk).update(identite_verifiee=True)
        portefeuille.marquer_paye(retrait, admin)
        self.assertEqual(Retrait.objects.get().statut, 'paye')

    def test_profil_indique_la_verification(self):
        self.assertFalse(self.client_inventeur.get('/api/v1/compte/profil/').json()['identite_verifiee'])


class PhotoAuDepotTestCase(DossierTestCase):

    def test_photo_enregistree(self):
        self.payer()
        client_agent = self.client_guichet(creer_agent())
        with self.settings(MEDIA_ROOT=self.dossier_media()):
            reponse = client_agent.post(f'{BASE}depots/', {
                'code_dossier': self.transaction.code_depot, 'etat': 'bon', 'numero_piece_deposant': 'CI-1',
                'identite_verifiee': 'true', 'piece_conforme': 'true',
                'photo': SimpleUploadedFile('piece.png', png(), content_type='image/png'),
            }, format='multipart')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertTrue(Depot.objects.get().photo_depot.name.startswith('photos_depot/'))

    def dossier_media(self):
        import tempfile
        dossier = tempfile.mkdtemp()
        self.addCleanup(__import__('shutil').rmtree, dossier, True)
        return dossier
