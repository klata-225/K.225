from django.urls import path, include
from rest_framework.routers import DefaultRouter
from transaction.viewsets.declaration_paiement_viewsets import PaiementDeclarationViewSet
from transaction.viewsets.transaction_viewsets import TransactionViewSet
from transaction.viewsets.webhook_viewsets import WebhookViewSet

router = DefaultRouter()

router.register(r'paiements', PaiementDeclarationViewSet, basename='paiement')
router.register(r'transactions', TransactionViewSet, basename='transaction')
router.register(r'webhook', WebhookViewSet, basename='webhook')

urlpatterns = [
    path('', include(router.urls)),
]