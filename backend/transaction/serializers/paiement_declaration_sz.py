from rest_framework import serializers
from backend.transaction.models.paiement_declaration import PaiementDeclaration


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
    def create(self, validated_data):
        # On extrait les déclarations avant la création
        declarations = validated_data.pop('declarations', [])

        # On crée le paiement
        paiement = PaiementDeclaration.objects.create(**validated_data)

        # On ajoute les déclarations après création
        if declarations:
            paiement.declarations.set(declarations)

        return paiement