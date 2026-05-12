from rest_framework import viewsets, permissions
from document.models.type_document import TypeDocument
from document.serializers.type_document_sz_ import TypeDocumentSerializer


class TypeDocumentViewSet(viewsets.ReadOnlyModelViewSet):
    
    queryset = TypeDocument.objects.filter(active=True)
    serializer_class = TypeDocumentSerializer
    permission_classes = [permissions.AllowAny]