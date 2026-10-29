from django.utils import timezone
from rest_framework import serializers

from base.fichiers import FichiersPrivesMixin
from document.models.trouver import DeclarationDecouverte
from document.serializers.perdu_serializer import MESSAGE_NOM_COMPLET, valider_lieu, valider_nom_complet
from document.serializers.type_document_serializer import TypeDocumentField, TypeDocumentSerializer, exiger_numero
from localisation.serializers import PaysField


class DeclarationDecouverteSerializer(FichiersPrivesMixin, serializers.ModelSerializer):
    """Photos de la pièce trouvée : liens signés de courte durée (base/fichiers.py)."""

    type_document = TypeDocumentField()
    # Affiche les détails du type document au lieu de juste l'id
    type_document_detail = TypeDocumentSerializer(
        source='type_document',
        read_only=True
    )
    # Code ISO alpha-2 (« FR ») : utile pour les passeports
    pays_delivrance = PaysField()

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
            'pays_delivrance',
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
        return valider_nom_complet(valeur)

    def validate_lieu_decouverte(self, valeur):
        return valider_lieu(valeur)

    def validate_date_decouverte(self, valeur):
        if valeur > timezone.localdate():
            raise serializers.ValidationError("La date de découverte ne peut pas être dans le futur.")
        return valeur

    def validate(self, data):
        exiger_numero(data, self.instance)
        return data


class RechercheSerializer(serializers.Serializer):
    """
    Recherche publique : il faut le nom complet tel qu'écrit sur le document ;
    le type et le numéro, facultatifs, affinent la recherche.
    """
    type_document = TypeDocumentField(required=False, allow_null=True)
    numero_document = serializers.CharField(required=False, allow_blank=True, max_length=100)
    nom_proprietaire = serializers.CharField(required=False, allow_blank=True, max_length=200)
    # Passeport : une pièce délivrée par un autre pays n'est pas proposée
    pays_delivrance = PaysField()

    def validate(self, data):
        # Même règle que les déclarations ; l'erreur reste générale (formulaire à un champ)
        if not valider_nom_complet(data.get('nom_proprietaire')):
            raise serializers.ValidationError(MESSAGE_NOM_COMPLET)
        return data
