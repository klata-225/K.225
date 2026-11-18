from django.contrib import admin
from unfold.admin import ModelAdmin
from transaction.models.paiement_declaration import PaiementDeclaration
from transaction.models.transaction import Transaction


@admin.register(PaiementDeclaration)
class PaiementDeclarationAdmin(ModelAdmin):
    list_display = [
        'inventeur',
        'montant',
        'statut',
        'reference_genius',
        'date_paiement',
        'created_at'
    ]
    list_filter = ['statut']
    search_fields = ['inventeur__telephone', 'reference_genius']
    readonly_fields = ['montant', 'reference_genius', 'lien_paiement', 'date_paiement', 'created_at', 'updated_at']
    raw_id_fields = ['inventeur']
    filter_horizontal = ['declarations']


@admin.register(Transaction)
class TransactionAdmin(ModelAdmin):
    """
    Consultation seulement : la libération se fait à la restitution au
    commissariat et le remboursement par l'action de l'API (règles métier).
    """
    list_display = [
        'perdant',
        'inventeur',
        'montant_recompense',
        'commission_klata',
        'part_police',
        'montant_inventeur',
        'statut_acces',
        'statut',
        'code_depot',
        'date_limite_depot',
        'date_liberation',
        'created_at'
    ]
    list_filter = ['statut_acces', 'statut']
    search_fields = [
        'perdant__telephone',
        'inventeur__telephone',
        'reference_genius',
        'code_depot',
        'code_retrait',
    ]
    readonly_fields = [
        'perdant', 'inventeur', 'declaration_perte', 'declaration_decouverte',
        'montant_recompense', 'commission_klata', 'part_police', 'montant_inventeur', 'score_correspondance',
        'statut_acces', 'date_reponse_acces', 'statut', 'reference_genius', 'lien_paiement', 'date_paiement',
        'code_depot', 'code_retrait', 'date_limite_depot', 'rappel_depot_envoye', 'rdv_commissariat', 'rdv_date',
        'date_liberation', 'created_at', 'updated_at',
    ]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
