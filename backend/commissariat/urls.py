from django.urls import path, include
from rest_framework.routers import DefaultRouter

from commissariat.viewsets import (
    AgentConnecteView,
    AlerteViewSet,
    ChangementMotDePasseView,
    CommissariatViewSet,
    ConnexionAgentView,
    DepotViewSet,
    DossierGuichetView,
    InventaireView,
    ReclamationViewSet,
    SignatureDechargeView,
)

router = DefaultRouter()
router.register(r'postes', CommissariatViewSet, basename='poste')
router.register(r'depots', DepotViewSet, basename='depot')
router.register(r'reclamations', ReclamationViewSet, basename='reclamation')
router.register(r'alertes', AlerteViewSet, basename='alerte')

urlpatterns = [
    path('', include(router.urls)),
    path('connexion/', ConnexionAgentView.as_view(), name='agent-connexion'),
    path('mot-de-passe/', ChangementMotDePasseView.as_view(), name='agent-mot-de-passe'),
    path('moi/', AgentConnecteView.as_view(), name='agent-moi'),
    path('dossiers/<str:code>/', DossierGuichetView.as_view(), name='dossier-guichet'),
    path('decharges/signer/', SignatureDechargeView.as_view(), name='decharge-signer'),
    path('inventaires/', InventaireView.as_view(), name='inventaires'),
]
