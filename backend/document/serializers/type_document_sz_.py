from rest_framework import serializers
from backend.document.models.type_document import TypeDocument
# created model serializer for type document

class TypeDocumentSerializer(serializers.ModelSerializer):

    class Meta:
        model = TypeDocument
        fields = [
            'id',
            'nom',
            'description',
            'montant_recompense',    # ← ajoute
            'commission_klata',      # ← ajoute
            'montant_inventeur',     # ← ajoute (property)
            'active',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']