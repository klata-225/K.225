from rest_framework import serializers
from backend.document.models.trouver import DeclarationDecouverte
from backend.document.serializers.type_document_sz_ import TypeDocumentSerializer


class DeclarationDecouverteSerializer(serializers.ModelSerializer):

    # Affiche les détails du type document au lieu de juste l'id
    type_document_detail = TypeDocumentSerializer(
        source='type_document',
        read_only=True
    )

    class Meta:
        model = DeclarationDecouverte
        fields = [
            'id',
            'inventeur',
            'type_document',        # pour écrire (envoyer l'id)
            'type_document_detail', # pour lire (voir les détails)
            'numero_document',
            'nom_sur_document',
            'date_decouverte',
            'lieu_decouverte',
            'photo_document',
            'statut',
            'active',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'inventeur',   # assigné automatiquement depuis le token
            'statut',      # changé par le système pas le frontend
            'created_at',
        ]