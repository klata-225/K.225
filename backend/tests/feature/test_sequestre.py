from django.test import override_settings

from document.models import DeclarationPerte
from notification.models.notification import Notification
from tests.support.factories import creer_compte
from tests.support.scenarios import DossierTestCase


class SequestreTestCase(DossierTestCase):

    # --- Écriture directe interdite ------------------------------------------

    def test_api_en_lecture_seule(self):
        self.assertEqual(self.client_perdant.patch(self.url, {'statut': 'en_sequestre'}, format='json').status_code, 405)
        self.assertEqual(self.client_perdant.delete(self.url).status_code, 405)
        self.assertEqual(self.client_perdant.post('/api/v1/transaction/transactions/', {}, format='json').status_code, 405)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_attente')

    def test_chaque_partie_voit_la_transaction(self):
        self.assertEqual(self.client_perdant.get(self.url).json()['role'], 'perdant')
        self.assertEqual(self.client_inventeur.get(self.url).json()['role'], 'inventeur')
        self.assertEqual(self.client_pour(creer_compte()).get(self.url).status_code, 404)

    def test_pieces_d_identite_jamais_partagees(self):
        # Nom, naissance et circonstances servent à vérifier la pièce ; les
        # photos de pièce d'identité du demandeur ne sont jamais transmises.
        detail = self.client_inventeur.get(self.url).json()['declaration_perte_detail']
        self.assertIn('date_naissance', detail)
        self.assertNotIn('piece_identite_recto', detail)
        self.assertNotIn('piece_identite_verso', detail)

    # --- Paiement --------------------------------------------------------------

    def test_seul_le_perdant_peut_payer(self):
        self.assertEqual(self.client_inventeur.post(f'{self.url}initier_sequestre/').status_code, 403)

    def test_reference_non_devinable(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.transaction.refresh_from_db()
        self.assertTrue(self.transaction.reference_paiement.startswith('KLT-SEQ-'))
        self.assertGreater(len(self.transaction.reference_paiement), 30)

    @override_settings(JEKO_WEBHOOK_SECRET='')
    def test_webhook_refuse_sans_jeton_configure(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.assertEqual(self.webhook().status_code, 503)

    def test_webhook_refuse_mauvais_jeton(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.assertEqual(self.webhook(jeton='faux').status_code, 401)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_attente')

    def test_webhook_refuse_mauvais_montant(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.assertEqual(self.webhook(montant='1.00').status_code, 400)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_attente')

    def test_webhook_reference_inconnue(self):
        # 200 : une référence étrangère à KLATA ne doit pas faire désactiver le webhook par Jèko
        reponse = self.webhook(reference='KLT-SEQ-INCONNUE')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['message'], 'Référence introuvable')

    def test_paiement_reussi(self):
        self.payer()
        self.assertEqual(self.transaction.statut, 'en_sequestre')
        self.assertRegex(self.transaction.code_depot, r'^DEP-\d{6}$')
        self.assertRegex(self.transaction.code_retrait, r'^RET-\d{6}$')
        self.assertIsNotNone(self.transaction.date_limite_depot)
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_verification')
        self.assertTrue(Notification.objects.filter(type_notif='SEQUESTRE').exists())

    def test_webhook_idempotent_et_echec_tardif_ignore(self):
        self.payer()
        self.assertEqual(self.webhook().json()['message'], 'Notification déjà traitée')
        self.assertEqual(self.webhook(statut='FAILED').status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_paiement_echoue_puis_retente(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.webhook(statut='FAILED')
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'echoue')
        self.payer()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_codes_montres_a_la_bonne_personne(self):
        self.payer()
        vu_inventeur = self.client_inventeur.get(self.url).json()
        vu_perdant = self.client_perdant.get(self.url).json()
        self.assertEqual(vu_inventeur['code_depot'], self.transaction.code_depot)
        self.assertIsNone(vu_inventeur['code_retrait'])
        self.assertIsNone(vu_perdant['code_depot'])
        # Le code de retrait n'apparaît qu'une fois la pièce au commissariat
        self.assertIsNone(vu_perdant['code_retrait'])
        self.assertEqual(vu_perdant['etape'], 2)

    # --- Remboursement -------------------------------------------------------------

    def test_remboursement_par_l_admin(self):
        self.payer()
        self.assertEqual(self.client_perdant.post(f'{self.url}rembourser/').status_code, 403)
        client_admin = self.client_pour(creer_compte(is_staff=True))
        self.assertEqual(client_admin.post(f'{self.url}rembourser/').status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'rembourse')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_recherche')

    def test_plus_de_remise_directe(self):
        self.payer()
        for action in ('confirmer_remise', 'confirmer_reception', 'liberer'):
            self.assertEqual(self.client_inventeur.post(f'{self.url}{action}/').status_code, 404, action)
