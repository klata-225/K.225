from rest_framework import serializers
from backend.compte.models.compte import Compte


class CompteSerializer(serializers.ModelSerializer):
    """
    Affichage du profil utilisateur.
    """
    class Meta:
        model = Compte
        fields = [
            'id',
            'telephone',
            'type_compte',
            'ville',
            'photo_profil',
            'is_verified',
            'date_joined',
        ]
        read_only_fields = [
            'id',
            'telephone',
            'is_verified',
            'date_joined',
        ]