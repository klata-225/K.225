from django.conf import settings
from rest_framework import serializers

from base.fichiers import FichiersPrivesMixin
from compte.models.compte import Compte

# Changer l'un de ces champs annule la vérification d'identité faite par KLATA :
# les retraits attendent alors une nouvelle vérification par l'équipe.
CHAMPS_IDENTITE = ('first_name', 'last_name', 'piece_identite_recto', 'piece_identite_verso')


class CompteSerializer(FichiersPrivesMixin, serializers.ModelSerializer):
    """
    Profil de l'utilisateur connecté (lecture et mise à jour partielle).
    Photos de la pièce d'identité : liens signés de courte durée (base/fichiers.py).
    """
    nom_complet = serializers.SerializerMethodField()
    # Dernier accord aux conditions d'utilisation, et version en vigueur : le
    # frontend redemande l'accord quand les deux versions diffèrent.
    cgu_version = serializers.SerializerMethodField()
    cgu_acceptees_le = serializers.SerializerMethodField()
    cgu_version_courante = serializers.SerializerMethodField()

    class Meta:
        model = Compte
        fields = [
            'id',
            'telephone',
            'first_name',
            'last_name',
            'nom_complet',
            'ville',
            'adresse',
            'piece_identite_recto',
            'piece_identite_verso',
            'is_verified',
            'identite_verifiee',
            'is_staff',
            'date_joined',
            'cgu_version',
            'cgu_acceptees_le',
            'cgu_version_courante',
        ]
        # Statuts attribués par KLATA : jamais modifiables par la personne elle-même
        read_only_fields = [
            'id',
            'telephone',
            'is_verified',
            'identite_verifiee',
            'is_staff',
            'date_joined',
        ]

    def get_nom_complet(self, obj):
        return obj.get_full_name()

    def _dernier_consentement(self, obj):
        if not hasattr(obj, '_dernier_consentement'):
            obj._dernier_consentement = obj.consentements.order_by('-accepte_le', '-pk').first()
        return obj._dernier_consentement

    def get_cgu_version(self, obj):
        consentement = self._dernier_consentement(obj)
        return consentement.version if consentement else None

    def get_cgu_acceptees_le(self, obj):
        consentement = self._dernier_consentement(obj)
        return serializers.DateTimeField().to_representation(consentement.accepte_le) if consentement else None

    def get_cgu_version_courante(self, obj):
        return settings.CGU_VERSION

    def update(self, instance, validated_data):
        identite_changee = any(
            champ in validated_data and validated_data[champ] != getattr(instance, champ)
            for champ in CHAMPS_IDENTITE
        )
        if identite_changee and instance.identite_verifiee:
            instance.identite_verifiee = False
            instance.identite_verifiee_le = None
        return super().update(instance, validated_data)
