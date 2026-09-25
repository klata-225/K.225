from django.utils import timezone
from rest_framework import serializers

from base.utils import normaliser_telephone, valider_telephone_ci
from document.models.perdu import DeclarationPerte
from document.serializers.type_document_serializer import TypeDocumentField, TypeDocumentSerializer


def valider_date_passee(valeur):
    if valeur and valeur > timezone.localdate():
        raise serializers.ValidationError("La date ne peut pas être dans le futur.")


class DeclarationPerteSerializer(serializers.ModelSerializer):

    type_document = TypeDocumentField()
    type_document_detail = TypeDocumentSerializer(
        source='type_document',
        read_only=True
    )
    # Obligatoire sans compte : c'est ce numéro qui rattachera la déclaration
    # au compte créé plus tard. Par défaut, le numéro du compte connecté.
    telephone_contact = serializers.CharField(max_length=25, required=False, allow_blank=True)

    class Meta:
        model = DeclarationPerte
        fields = [
            'id',
            'perdant',
            'telephone_contact',
            'numero_verifie',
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
            'reference_suivi',
            'active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'perdant',  # assigné depuis le jeton ou au rattachement du compte
            'numero_verifie',
            'statut',   # géré par le système
            'active',
            'created_at',
            'updated_at',
        ]

    def validate_telephone_contact(self, valeur):
        valeur = normaliser_telephone(valeur)
        if valeur:
            valider_telephone_ci(valeur)
        return valeur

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

    def validate(self, data):
        request = self.context.get('request')
        connecte = request is not None and request.user.is_authenticated
        if self.instance is None and not connecte:
            if not data.get('telephone_contact'):
                raise serializers.ValidationError(
                    {'telephone_contact': "Indiquez le numéro où vous prévenir."}
                )
            if data.get('piece_identite_recto') or data.get('piece_identite_verso'):
                raise serializers.ValidationError(
                    {'piece_identite_recto': "Connectez-vous pour joindre une pièce d'identité."}
                )
        return data
