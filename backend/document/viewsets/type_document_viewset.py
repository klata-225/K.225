from rest_framework import viewsets, permissions
from backend.document.models.type_document import TypeDocument
from backend.document.serializers.type_document_sz_ import TypeDocumentSerializer


class TypeDocumentViewSet(viewsets.ReadOnlyModelViewSet): #permet lecture  seule par list et id
        # Quelles données montrer ?
    queryset = TypeDocument.objects.filter(active=True)
        # Comment les convertir en JSON ?
    serializer_class = TypeDocumentSerializer
        # Qui peut accéder  ?
    permission_classes = [permissions.AllowAny]