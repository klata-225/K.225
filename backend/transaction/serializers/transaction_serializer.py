from rest_framework import serializers
from backend.transaction.models.transaction import Transaction


class TransactionSerializer(serializers.ModelSerializer):

    class Meta:
        model = Transaction
        fields = [
            'id',
            'perdant',
            'inventeur',
            'montant_recompense',
            'statut',
            'reference_genius',
            'lien_paiement',
            'date_liberation',
            'created_at',
        ]
 # On supprime validate_montant_recompense()
# Car le montant est FIXE — pas de validation nécessaire

# Les trois montants deviennent read_only
    read_only_fields = [
    'id',
    'perdant',
    'inventeur',
    'montant_recompense',  # fixé par TypeDocument
    'commission_klata',    # fixé par TypeDocument
    'montant_inventeur',   # calculé automatiquement
    'statut',
    'reference_genius',
    'lien_paiement',
    'date_liberation',
    'created_at',
    ]