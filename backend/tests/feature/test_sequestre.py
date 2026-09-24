from django.test import override_settings
from rest_framework.test import APIClient

from document.models import DeclarationDecouverte, DeclarationPerte
from notification.models.notification import Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from transaction.models.transaction import Transaction

URL_WEBHOOK = '/api/transaction/webhook/genius_pay/'
JETON = 'jeton-de-test'


@override_settings(GENIUS_PAY_WEBHOOK_TOKEN=JETON)
class SequestreTestCase(BaseTestCase):

    def setUp(self):
        self.perdant = creer_compte('PERDANT')
        self.inventeur = creer_compte('INVENTEUR')
        decouverte = creer_decouverte(self.inventeur)
        perte = creer_perte(self.perdant)
        self.client_perdant = self.client_pour(self.perdant)
        self.client_inventeur = self.client_pour(self.inventeur)
        # Circuit : réclamation par le propriétaire, accès accordé par l'inventeur
        dossier = self.client_perdant.post('/api/transaction/transactions/reclamer/', {
            'decouverte': decouverte.pk, 'declaration_perte': perte.pk,
        }, format='json').json()
        self.url = f"/api/transaction/transactions/{dossier['id']}/"
        self.assertEqual(self.client_inventeur.post(f'{self.url}accorder_acces/').status_code, 200)
        self.transaction = Transaction.objects.get()

    def webhook(self, statut='SUCCESS', montant='5000.00', jeton=JETON, reference=None):
        self.transaction.refresh_from_db()
        return APIClient().post(URL_WEBHOOK, {
            'reference': reference or self.transaction.reference_genius,
            'statut': statut,
            'montant': montant,
        }, format='json', HTTP_X_GENIUS_WEBHOOK_TOKEN=jeton)

    def payer(self):
        reponse = self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self.webhook().status_code, 200)
        self.transaction.refresh_from_db()

    # --- Écriture directe interdite ------------------------------------------

    def test_api_en_lecture_seule(self):
        self.assertEqual(self.client_perdant.patch(self.url, {'statut': 'en_sequestre'}, format='json').status_code, 405)
        self.assertEqual(self.client_perdant.delete(self.url).status_code, 405)
        self.assertEqual(self.client_perdant.post('/api/transaction/transactions/', {}, format='json').status_code, 405)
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
        self.assertTrue(self.transaction.reference_genius.startswith('KLT-SEQ-'))
        self.assertGreater(len(self.transaction.reference_genius), 30)

    @override_settings(GENIUS_PAY_WEBHOOK_TOKEN='')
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
        self.assertEqual(self.webhook(reference='KLT-SEQ-INCONNUE').status_code, 404)

    def test_paiement_reussi(self):
        self.payer()
        self.assertEqual(self.transaction.statut, 'en_sequestre')
        self.assertEqual(len(self.transaction.code_restitution), 6)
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

    def test_code_visible_uniquement_par_le_perdant(self):
        self.payer()
        self.assertEqual(self.client_perdant.get(self.url).json()['code_restitution'], self.transaction.code_restitution)
        self.assertIsNone(self.client_inventeur.get(self.url).json()['code_restitution'])

    # --- Remise et libération --------------------------------------------------

    def test_parcours_complet(self):
        self.payer()
        code = self.transaction.code_restitution
        faux = '000000' if code != '000000' else '111111'
        reponse = self.client_inventeur.post(f'{self.url}confirmer_remise/', {'code_restitution': faux}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.tentatives_code, 1)

        reponse = self.client_inventeur.post(f'{self.url}confirmer_remise/', {'code_restitution': code}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertTrue(reponse.json()['confirme_par_inventeur'])

        # Libération impossible tant que le perdant n'a pas confirmé
        admin = creer_compte(is_staff=True)
        client_admin = self.client_pour(admin)
        self.assertEqual(client_admin.post(f'{self.url}liberer/').status_code, 400)

        self.assertEqual(self.client_perdant.post(f'{self.url}confirmer_reception/').status_code, 200)
        self.assertEqual(DeclarationPerte.objects.get().statut, 'confirme')

        # Seul un administrateur peut libérer
        self.assertEqual(self.client_perdant.post(f'{self.url}liberer/').status_code, 403)
        reponse = client_admin.post(f'{self.url}liberer/')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'libere')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'cloture')
        self.assertEqual(DeclarationDecouverte.objects.get().statut, 'cloture')

    def test_seul_l_inventeur_confirme_la_remise(self):
        self.payer()
        reponse = self.client_perdant.post(
            f'{self.url}confirmer_remise/', {'code_restitution': self.transaction.code_restitution}, format='json'
        )
        self.assertEqual(reponse.status_code, 400)

    def test_blocage_du_code_apres_5_erreurs(self):
        self.payer()
        code = self.transaction.code_restitution
        faux = '000000' if code != '000000' else '111111'
        for _ in range(5):
            self.client_inventeur.post(f'{self.url}confirmer_remise/', {'code_restitution': faux}, format='json')
        reponse = self.client_inventeur.post(f'{self.url}confirmer_remise/', {'code_restitution': code}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_remboursement(self):
        self.payer()
        client_admin = self.client_pour(creer_compte(is_staff=True))
        self.assertEqual(client_admin.post(f'{self.url}rembourser/').status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'rembourse')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_recherche')
