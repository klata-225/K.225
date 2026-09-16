from rest_framework import serializers
from backend.transaction.models.transaction import Transaction
from backend.document.serializers.perdu_serializer import DeclarationPerteSerializer
from backend.document.serializers.trouver_serializer import DeclarationDecouverteSerializer


class TransactionSerializer(serializers.ModelSerializer):
    declaration_perte_detail = DeclarationPerteSerializer(
        source='declaration_perte',
        read_only=True
    )
    declaration_decouverte_detail = DeclarationDecouverteSerializer(
        source='declaration_decouverte',
        read_only=True
    )

    class Meta:
        model = Transaction
        fields = [
            'id',
            'perdant',
            'inventeur',
            'declaration_perte',
            'declaration_perte_detail',
            'declaration_decouverte',
            'declaration_decouverte_detail',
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