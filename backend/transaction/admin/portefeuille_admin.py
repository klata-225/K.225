from django.contrib import admin, messages

from transaction import portefeuille
from transaction.models import Lot, ReferencePaiement, Retrait


@admin.register(Retrait)
class RetraitAdmin(admin.ModelAdmin):
    """
    Traitement manuel des retraits (en attendant l'API de versement) :
    1. faire le transfert Mobile Money au numéro indiqué ;
    2. sélectionner la demande et choisir « Marquer comme payé »
       (indiquer la référence du transfert dans le champ prévu avant l'action) ;
    ou « Rejeter » : le montant revient au solde de la personne.
    """
    list_display = ['inventeur', 'identite', 'montant', 'operateur', 'telephone', 'statut', 'created_at', 'traite_le']
    list_select_related = ['inventeur']

    @admin.display(description="Identité vérifiée", boolean=True)
    def identite(self, retrait):
        return retrait.inventeur.identite_verifiee
    list_filter = ['statut', 'operateur']
    search_fields = ['inventeur__telephone', 'telephone', 'reference_operateur']
    readonly_fields = ['inventeur', 'montant', 'operateur', 'telephone', 'statut', 'traite_par', 'traite_le',
                       'created_at', 'updated_at']
    fields = readonly_fields[:5] + ['reference_operateur', 'motif_rejet'] + readonly_fields[5:]
    actions = ['marquer_paye', 'rejeter']

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description="Marquer comme payé (transfert effectué)")
    def marquer_paye(self, request, queryset):
        for retrait in queryset:
            try:
                portefeuille.marquer_paye(retrait, request.user, retrait.reference_operateur)
            except portefeuille.ErreurRetrait as exc:
                self.message_user(request, f"{retrait} : {exc}", messages.WARNING)

    @admin.action(description="Rejeter (le montant revient au solde)")
    def rejeter(self, request, queryset):
        for retrait in queryset:
            try:
                portefeuille.rejeter(retrait, request.user, retrait.motif_rejet or "demande rejetée par KLATA")
            except portefeuille.ErreurRetrait as exc:
                self.message_user(request, f"{retrait} : {exc}", messages.WARNING)


@admin.register(Lot)
class LotAdmin(admin.ModelAdmin):
    list_display = ['pk', 'perdant', 'inventeur', 'montant_recompense', 'statut', 'date_paiement', 'created_at']
    list_filter = ['statut']
    search_fields = ['perdant__telephone', 'inventeur__telephone', 'reference_genius']
    readonly_fields = ['perdant', 'inventeur', 'montant_recompense', 'commission_klata', 'montant_inventeur',
                       'montants_unitaires', 'statut', 'reference_genius', 'lien_paiement', 'date_paiement',
                       'created_at', 'updated_at']

    def has_add_permission(self, request):
        return False


@admin.register(ReferencePaiement)
class ReferencePaiementAdmin(admin.ModelAdmin):
    """Historique des liens de paiement. Filtrer sur « doublon » pour les paiements à rembourser."""
    list_display = ['reference', 'montant', 'statut', 'dossier', 'lot', 'paiement_declaration', 'created_at',
                    'traitee_le']
    list_filter = ['statut']
    search_fields = ['reference']
    readonly_fields = ['reference', 'dossier', 'lot', 'paiement_declaration', 'montant', 'lien_paiement', 'statut',
                       'created_at', 'traitee_le']

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
