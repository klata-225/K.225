from django.urls import path, include
from rest_framework.routers import DefaultRouter
from transaction.viewsets.declaration_paiement_viewsets import PaiementDeclarationViewSet
from transaction.viewsets.transaction_viewsets import TransactionViewSet
from transaction.viewsets.webhook_viewsets import WebhookViewSet
from transaction.viewsets.pack_portefeuille_viewsets import LotViewSet, PortefeuilleView, RetraitViewSet
from transaction.viewsets.simulation_viewsets import SimulationPaiementView, VerificationPaiementView

router = DefaultRouter()

router.register(r'paiements', PaiementDeclarationViewSet, basename='paiement')
router.register(r'transactions', TransactionViewSet, basename='transaction')
router.register(r'webhook', WebhookViewSet, basename='webhook')
router.register(r'packs', LotViewSet, basename='pack')
router.register(r'retraits', RetraitViewSet, basename='retrait')

urlpatterns = [
    path('', include(router.urls)),
    path('portefeuille/', PortefeuilleView.as_view(), name='portefeuille'),
    # Retour du payeur sur le site : statut réel du paiement
    path('verifier-paiement/', VerificationPaiementView.as_view(), name='verifier-paiement'),
    # Développement local : confirmation d'un paiement simulé (404 hors simulation)
    path('simulation/payer/', SimulationPaiementView.as_view(), name='simulation-payer'),
]