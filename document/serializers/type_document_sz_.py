from rest_framework import serializers
from document.models.type_document import TypeDocument
# created model serializer for type document

class TypeDocumentSerializer(serializers.ModelSerializer):

    class Meta:
        model = TypeDocument
        fields = [
            'id',
            'nom',
            'description',
            'active',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']