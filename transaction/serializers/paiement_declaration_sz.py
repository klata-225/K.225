from rest_framework import serializers
from transaction.models.paiement_declaration import PaiementDeclaration


class PaiementDeclarationSerializer(serializers.ModelSerializer):

    class Meta:
        model = PaiementDeclaration
        fields = [
            'id',
            'inventeur',
            'declarations',
            'montant',
            'statut',
            'reference_genius',
            'lien_paiement',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'inventeur',      # assigné automatiquement
            'montant',        # toujours 100 FCFA
            'statut',         # géré par le système
            'reference_genius', # retourné par Genius Pay
            'lien_paiement',    # généré par Genius Pay
            'created_at',
        ]