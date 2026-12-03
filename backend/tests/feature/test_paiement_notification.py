from django.test import override_settings
from rest_framework.test import APIClient

from notification.models.notification import Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte
from transaction.models import PaiementDeclaration

URL_PAIEMENTS = '/api/v1/transaction/paiements/'
JETON = 'jeton-de-test'


@override_settings(GENIUS_PAY_WEBHOOK_TOKEN=JETON)
class PaiementDeclarationTestCase(BaseTestCase):

    def setUp(self):
        self.inventeur = creer_compte()
        self.client = self.client_pour(self.inventeur)
        self.decouverte = creer_decouverte(self.inventeur, frais_payes=False)

    def test_parcours_de_paiement(self):
        reponse = self.client.post(URL_PAIEMENTS, {'declarations': [self.decouverte.pk], 'montant': 1}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.json()['montant'], '100.00')
        paiement_id = reponse.json()['id']

        self.assertEqual(self.client.post(f'{URL_PAIEMENTS}{paiement_id}/initier_paiement/').status_code, 200)
        reference = PaiementDeclaration.objects.get().reference_genius
        reponse = APIClient().post('/api/v1/transaction/webhook/genius_pay/', {
            'reference': reference, 'statut': 'SUCCESS', 'montant': '100.00',
        }, format='json', HTTP_X_GENIUS_WEBHOOK_TOKEN=JETON)
        self.assertEqual(reponse.status_code, 200)
        self.decouverte.refresh_from_db()
        self.assertTrue(self.decouverte.frais_payes)

    def test_pas_deux_paiements_pour_la_meme_piece(self):
        premier = self.client.post(URL_PAIEMENTS, {'declarations': [self.decouverte.pk]}, format='json').json()['id']
        # Nouvel essai : le paiement en attente est repris, aucun second paiement n'est créé
        reponse = self.client.post(URL_PAIEMENTS, {'declarations': [self.decouverte.pk]}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['id'], premier)
        self.assertEqual(PaiementDeclaration.objects.count(), 1)

    def test_double_clic_meme_lien(self):
        paiement_id = self.client.post(URL_PAIEMENTS, {'declarations': [self.decouverte.pk]}, format='json').json()['id']
        premier = self.client.post(f'{URL_PAIEMENTS}{paiement_id}/initier_paiement/').json()['lien_paiement']
        second = self.client.post(f'{URL_PAIEMENTS}{paiement_id}/initier_paiement/').json()['lien_paiement']
        self.assertEqual(premier, second)

    def test_declaration_d_un_autre_refusee(self):
        autre = creer_decouverte(creer_compte(), frais_payes=False)
        reponse = self.client.post(URL_PAIEMENTS, {'declarations': [autre.pk]}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_liste_vide_refusee(self):
        self.assertEqual(self.client.post(URL_PAIEMENTS, {'declarations': []}, format='json').status_code, 400)

    def test_ni_modification_ni_suppression(self):
        paiement = PaiementDeclaration.objects.create(inventeur=self.inventeur, montant=100)
        self.assertEqual(self.client.patch(f'{URL_PAIEMENTS}{paiement.pk}/', {}, format='json').status_code, 405)
        self.assertEqual(self.client.delete(f'{URL_PAIEMENTS}{paiement.pk}/').status_code, 405)


class NotificationTestCase(BaseTestCase):

    def setUp(self):
        self.compte = creer_compte()
        self.client = self.client_pour(self.compte)
        self.notification = Notification.objects.create(
            destinataire=self.compte, titre='Test', message='Message', type_notif='MATCH'
        )
        Notification.objects.create(destinataire=creer_compte(), titre='Autre', message='x', type_notif='MATCH')

    def test_liste_uniquement_les_siennes(self):
        self.assertEqual(self.client.get('/api/v1/notification/').json()['count'], 1)

    def test_creation_interdite(self):
        self.assertEqual(self.client.post('/api/v1/notification/', {'titre': 'x', 'message': 'y'}, format='json').status_code, 405)

    def test_marquer_lu(self):
        self.client.post(f'/api/v1/notification/{self.notification.pk}/marquer_lu/')
        self.notification.refresh_from_db()
        self.assertTrue(self.notification.is_read)
        self.assertEqual(self.client.get('/api/v1/notification/non_lues/').json()['nombre'], 0)
