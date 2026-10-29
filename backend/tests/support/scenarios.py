"""
Scénario commun : un dossier réclamé par le propriétaire et accordé par la
personne qui a trouvé la pièce, prêt à être payé.
"""
import hashlib
import hmac
import json
from decimal import Decimal

from django.test import override_settings
from rest_framework.test import APIClient

from commissariat.models import Agent, Commissariat
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from transaction.models.transaction import Transaction

URL_WEBHOOK = '/api/v1/transaction/webhook/jeko/'
JETON_WEBHOOK = 'secret-de-test'
STATUTS_JEKO = {'SUCCESS': 'success', 'FAILED': 'error', 'PENDING': 'pending'}


def notifier_jeko(reference, statut='SUCCESS', montant='5000.00', secret=JETON_WEBHOOK,
                  evenement='TRANSACTION_COMPLETED', type_transaction='payment', avec_reference=True):
    """Notification Jèko signée, comme l'envoie Jèko (corps sans enveloppe, montant en centimes)."""
    details = {'id': f'pr-{reference}', 'reference': reference} if avec_reference else {'id': f'pr-{reference}'}
    corps = json.dumps({
        'id': f'txn-{reference}',
        'amount': {'amount': int(Decimal(montant) * 100), 'currency': 'XOF'},
        'fees': {'amount': 0, 'currency': 'XOF'},
        'status': STATUTS_JEKO.get(statut, statut),
        'paymentMethod': 'wave',
        'transactionType': type_transaction,
        'executedAt': '2026-10-22 10:00:00',
        'transactionDetails': details,
    }).encode()
    signature = hmac.new(secret.encode(), corps, hashlib.sha256).hexdigest()
    return APIClient().post(URL_WEBHOOK, corps, content_type='application/json',
                            HTTP_JEKO_SIGNATURE=signature, HTTP_JEKO_EVENT=evenement)


def creer_agent(code_poste='ABJ-01', matricule=None, **extra):
    compte = creer_compte()
    return Agent.objects.create(
        compte=compte,
        matricule=matricule or f"M-{compte.pk}",
        nom=extra.pop('nom', 'Koffi Tyson'),
        grade=extra.pop('grade', 'COMMISSAIRE'),
        commissariat=Commissariat.objects.get(code=code_poste),
        **extra,
    )


@override_settings(JEKO_WEBHOOK_SECRET=JETON_WEBHOOK)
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

    def webhook(self, statut='SUCCESS', montant='5000.00', jeton=JETON_WEBHOOK, reference=None):
        self.transaction.refresh_from_db()
        return notifier_jeko(reference or self.transaction.reference_paiement, statut, montant, secret=jeton)

    def payer(self):
        reponse = self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self.webhook().status_code, 200)
        self.transaction.refresh_from_db()
