from rest_framework import serializers
from document.models.perdu import DeclarationPerte
from document.serializers.type_document_sz_ import TypeDocumentSerializer


class DeclarationPerteSerializer(serializers.ModelSerializer):

    type_document_detail = TypeDocumentSerializer(
        source='type_document',
        read_only=True
    )

    class Meta:
        model = DeclarationPerte
        fields = [
            'id',
            'perdant',
            'type_document',
            'type_document_detail',
            'numero_document',
            'nom_proprietaire',
            'date_naissance',
            'lieu_naissance',
            'taille_approx',
            'teint',
            'date_perte',
            'lieu_perte',
            'description_perte',
            'statut',
            'active',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'perdant',  # assigné après inscription
            'statut',   # géré par le système
            'created_at',
        ]

    def validate(self, data):
        """
        Le perdant doit renseigner au moins
        le numéro OU le nom sur le document
        """
        if not data.get('numero_document') and not data.get('nom_proprietaire'):
            raise serializers.ValidationError(
                "Renseignez au moins le numéro ou le nom du propriétaire."
            )
        return data