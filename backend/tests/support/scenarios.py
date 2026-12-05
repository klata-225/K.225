"""
Scénario commun : un dossier réclamé par le propriétaire et accordé par la
personne qui a trouvé la pièce, prêt à être payé.
"""
from django.test import override_settings
from rest_framework.test import APIClient

from commissariat.models import Agent, Commissariat
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from transaction.models.transaction import Transaction

URL_WEBHOOK = '/api/v1/transaction/webhook/genius_pay/'
JETON_WEBHOOK = 'jeton-de-test'


def creer_agent(code_poste='ABJ-01', matricule=None, **extra):
    compte = creer_compte()
    return Agent.objects.create(
        compte=compte,
        matricule=matricule or f"M-{compte.pk}",
        nom=extra.pop('nom', 'Koffi Tyson'),
        grade=extra.pop('grade', 'COMMISSAIRE'),
        commissariat=Commissariat.objects.get(code=code_poste),
        # Agent déjà installé : son mot de passe provisoire a été changé
        mot_de_passe_provisoire=extra.pop('mot_de_passe_provisoire', False),
        **extra,
    )


@override_settings(GENIUS_PAY_WEBHOOK_TOKEN=JETON_WEBHOOK)
class DossierTestCase(BaseTestCase):

    def setUp(self):
        self.perdant = creer_compte()
        self.inventeur = creer_compte()
        decouverte = creer_decouverte(self.inventeur)
        perte = creer_perte(self.perdant)
        self.client_perdant = self.client_pour(self.perdant)
        self.client_inventeur = self.client_pour(self.inventeur)
        dossier = self.client_perdant.post('/api/v1/transaction/transactions/reclamer/', {
            'decouverte': decouverte.pk, 'declaration_perte': perte.pk,
        }, format='json').json()
        self.url = f"/api/v1/transaction/transactions/{dossier['id']}/"
        self.assertEqual(self.client_inventeur.post(f'{self.url}accorder_acces/').status_code, 200)
        self.transaction = Transaction.objects.get()

<<<<<<< Updated upstream
    def webhook(self, statut='SUCCESS', montant=None, jeton=JETON_WEBHOOK, reference=None):
        """Notification de paiement ; montant par défaut : celui attendu pour la référence (grille en vigueur)."""
        from transaction.models import ReferencePaiement
=======
    def webhook(self, statut='SUCCESS', montant='3000.00', jeton=JETON_WEBHOOK, reference=None):
>>>>>>> Stashed changes
        self.transaction.refresh_from_db()
        reference = reference or self.transaction.reference_genius
        if montant is None:
            attendue = ReferencePaiement.objects.filter(reference=reference).first()
            montant = str(attendue.montant if attendue else self.transaction.montant_recompense)
        return APIClient().post(URL_WEBHOOK, {
            'reference': reference,
            'statut': statut,
            'montant': montant,
        }, format='json', HTTP_X_GENIUS_WEBHOOK_TOKEN=jeton)

    def payer(self):
        reponse = self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self.webhook().status_code, 200)
        self.transaction.refresh_from_db()
