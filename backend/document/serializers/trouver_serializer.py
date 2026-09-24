from django.utils import timezone
from rest_framework import serializers

from document.models.trouver import DeclarationDecouverte
from document.serializers.type_document_sz_ import TypeDocumentField, TypeDocumentSerializer


class DeclarationDecouverteSerializer(serializers.ModelSerializer):

    type_document = TypeDocumentField()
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
            'type_document',        # pour écrire (id, slug ou code)
            'type_document_detail', # pour lire (voir les détails)
            'numero_document',
            'nom_sur_document',
            'info_complementaire',
            'date_decouverte',
            'lieu_decouverte',
            'description',
            'photo_document',
            'photo_document_verso',
            'frais_payes',
            'statut',
            'active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'inventeur',   # assigné depuis le jeton
            'frais_payes', # mis à jour par le webhook de paiement
            'statut',      # changé par le système
            'active',
            'created_at',
            'updated_at',
        ]

    def validate_nom_sur_document(self, valeur):
        if len(valeur.strip()) < 3:
            raise serializers.ValidationError("Le nom doit contenir au moins 3 caractères.")
        return valeur.strip()

    def validate_date_decouverte(self, valeur):
        if valeur > timezone.localdate():
            raise serializers.ValidationError("La date de découverte ne peut pas être dans le futur.")
        return valeur


class RechercheSerializer(serializers.Serializer):
    """
    Recherche publique : il faut le type et soit le numéro complet,
    soit le nom complet tel qu'écrit sur le document.
    """
    type_document = TypeDocumentField()
    numero_document = serializers.CharField(required=False, allow_blank=True, max_length=100)
    nom_proprietaire = serializers.CharField(required=False, allow_blank=True, max_length=200)

    def validate(self, data):
        numero = (data.get('numero_document') or '').strip()
        nom = (data.get('nom_proprietaire') or '').strip()
        if not numero and not nom:
            raise serializers.ValidationError(
                "Veuillez renseigner le type de document et au moins le nom ou le numéro."
            )
        if nom and len(nom.split()) < 2 and not numero:
            raise serializers.ValidationError(
                "Indiquez le nom et au moins un prénom tels qu'écrits sur le document."
            )
        return data
