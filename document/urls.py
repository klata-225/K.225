from django.urls import path, include
from rest_framework.routers import DefaultRouter
from document.viewsets.type_document_viewset import TypeDocumentViewSet
from document.viewsets.trouver_viewset import DeclarationDecouverteViewSet
from document.viewsets.perdu_viewset import DeclarationPerteViewSet

router = DefaultRouter()
router.register(r'types', TypeDocumentViewSet, basename='type-document')
router.register(r'decouvertes', DeclarationDecouverteViewSet, basename='declaration-decouverte')
router.register(r'pertes', DeclarationPerteViewSet, basename='declaration-perte')

urlpatterns = [
    path('', include(router.urls)),
]