from django.contrib import admin
from backend.transaction.models.paiement_declaration import PaiementDeclaration
from backend.transaction.models.transaction import Transaction


@admin.register(PaiementDeclaration)
class PaiementDeclarationAdmin(admin.ModelAdmin):
    list_display = [
        'inventeur',
        'montant',
        'statut',
        'reference_genius',
        'created_at'
    ]
    list_filter = ['statut']
    search_fields = ['inventeur__username', 'reference_genius']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = [
        'perdant',
        'inventeur',
        'montant_recompense',
        'commission_klata',
        'montant_inventeur',
        'statut',
        'date_liberation',
        'created_at'
    ]
    list_filter = ['statut']
    search_fields = [
        'perdant__username',
        'inventeur__username',
        'reference_genius'
    ]
    readonly_fields = [
        'created_at',
        'updated_at',
        'date_liberation'
    ]