import re

from django.utils import timezone
from rest_framework import serializers

from base.fichiers import FichiersPrivesMixin
from base.utils import normaliser_telephone, valider_telephone_ci
from document.models.perdu import DeclarationPerte
from document.serializers.type_document_serializer import TypeDocumentField, TypeDocumentSerializer, exiger_numero
from localisation.serializers import PaysField


def valider_date_passee(valeur):
    if valeur and valeur > timezone.localdate():
        raise serializers.ValidationError("La date ne peut pas être dans le futur.")


MESSAGE_NOM_COMPLET = "Indiquez le nom et au moins un prénom, tels qu'ils figurent sur la pièce."
MESSAGE_LIEU = "Indiquez un lieu d'au moins 2 caractères, avec au moins une lettre (ex. « Plateau », « Rue 12 »)."

# Mots faits de lettres (accents compris), reliés par des tirets ou des apostrophes : N'Guessan, Aya-Marie
_MOT_DU_NOM = re.compile(r"[^\W\d_]+(?:['’-][^\W\d_]+)*")


def valider_nom_complet(valeur):
    """
    Nom et au moins un prénom, tels qu'écrits sur la pièce : au moins deux
    mots, uniquement des lettres, espaces, tirets et apostrophes. Renvoie le
    nom sans espaces superflus ; une valeur vide est laissée aux règles
    d'obligation du sérialiseur.
    """
    mots = (valeur or '').split()
    if not mots:
        return ''
    if len(mots) < 2 or not all(_MOT_DU_NOM.fullmatch(mot) for mot in mots):
        raise serializers.ValidationError(MESSAGE_NOM_COMPLET)
    return ' '.join(mots)


def valider_lieu(valeur):
    """Lieu : au moins 2 caractères dont une lettre ; les chiffres sont permis (« arrêt 34 »)."""
    valeur = (valeur or '').strip()
    if not valeur:
        return ''
    if len(valeur) < 2 or not any(c.isalpha() for c in valeur):
        raise serializers.ValidationError(MESSAGE_LIEU)
    return valeur


class DeclarationPerteSerializer(FichiersPrivesMixin, serializers.ModelSerializer):
    """Photos de la pièce d'identité : liens signés de courte durée (base/fichiers.py)."""

    type_document = TypeDocumentField()
    type_document_detail = TypeDocumentSerializer(
        source='type_document',
        read_only=True
    )
    # Obligatoire sans compte : c'est ce numéro qui rattachera la déclaration
    # au compte créé plus tard. Par défaut, le numéro du compte connecté.
    telephone_contact = serializers.CharField(max_length=25, required=False, allow_blank=True)
    # Codes ISO alpha-2 (« FR ») ; vide : Côte d'Ivoire ou non précisé
    pays_naissance = PaysField()
    pays_delivrance = PaysField()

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
            'pays_naissance',
            'pays_delivrance',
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
        return valider_nom_complet(valeur)

    def validate_lieu_naissance(self, valeur):
        return valider_lieu(valeur)

    def validate_lieu_perte(self, valeur):
        return valider_lieu(valeur)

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
        exiger_numero(data, self.instance)
        return data
