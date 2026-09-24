from django.utils import timezone
from rest_framework import serializers

from document.models.perdu import DeclarationPerte
from document.serializers.type_document_sz_ import TypeDocumentField, TypeDocumentSerializer


class DeclarationPerteSerializer(serializers.ModelSerializer):

    type_document = TypeDocumentField()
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
            'type_declaration',
            'numero_document',
            'nom_proprietaire',
            'date_naissance',
            'lieu_naissance',
            'info_complementaire',
            'date_perte',
            'lieu_perte',
            'description_perte',
            'piece_identite_recto',
            'piece_identite_verso',
            'statut',
            'active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'perdant',  # assigné depuis le jeton
            'statut',   # géré par le système
            'active',
            'created_at',
            'updated_at',
        ]

    def validate_nom_proprietaire(self, valeur):
        if len(valeur.strip()) < 3:
            raise serializers.ValidationError("Le nom doit contenir au moins 3 caractères.")
        return valeur.strip()

    def validate_date_perte(self, valeur):
        if valeur > timezone.localdate():
            raise serializers.ValidationError("La date de perte ne peut pas être dans le futur.")
        return valeur

    def validate_date_naissance(self, valeur):
        if valeur and valeur >= timezone.localdate():
            raise serializers.ValidationError("La date de naissance doit être dans le passé.")
        return valeur
