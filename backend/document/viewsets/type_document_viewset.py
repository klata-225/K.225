from rest_framework import permissions, viewsets

from document.models.type_document import TypeDocument
from document.serializers.type_document_serializer import TypeDocumentSerializer


class TypeDocumentViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Liste publique des types de documents et de leur grille tarifaire.
    """
    queryset = TypeDocument.objects.filter(active=True)
    serializer_class = TypeDocumentSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None
