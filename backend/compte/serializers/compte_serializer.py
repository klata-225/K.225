from rest_framework import serializers
from compte.models.compte import Compte


class CompteSerializer(serializers.ModelSerializer):
    """
    Profil de l'utilisateur connecté (lecture et mise à jour partielle).
    """
    nom_complet = serializers.SerializerMethodField()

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
