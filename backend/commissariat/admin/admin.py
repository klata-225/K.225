from django.contrib import admin

from commissariat.models import Agent, Alerte, Commissariat, Depot


@admin.register(Commissariat)
class CommissariatAdmin(admin.ModelAdmin):
    list_display = ['code', 'nom', 'ville', 'commune', 'quartier', 'telephone', 'latitude', 'longitude',
                    'ouvert', 'ouvert_weekend', 'active']
    list_filter = ['ville', 'commune', 'ouvert', 'ouvert_weekend', 'active']
    search_fields = ['code', 'nom', 'quartier', 'adresse']


@admin.register(Agent)
class AgentAdmin(admin.ModelAdmin):
    """
    Création d'un agent : créer d'abord son compte (téléphone) dans « Comptes »,
    puis le profil ici. L'agent se connecte ensuite par SMS avec ce téléphone.
    """
    list_display = ['matricule', 'nom', 'grade', 'commissariat', 'compte', 'active']
    list_filter = ['grade', 'commissariat', 'active']
    search_fields = ['matricule', 'nom', 'compte__telephone']
    raw_id_fields = ['compte']


@admin.register(Depot)
class DepotAdmin(admin.ModelAdmin):
    """Registre en consultation : les dépôts et restitutions passent par le guichet."""
    list_display = ['dossier', 'commissariat', 'statut', 'etat_piece', 'agent_depot', 'date_depot', 'date_restitution']
    list_filter = ['statut', 'commissariat', 'etat_piece']
    search_fields = ['dossier__code_depot', 'dossier__code_retrait', 'numero_piece_deposant', 'numero_piece_proprietaire']
    readonly_fields = [
        'dossier', 'commissariat', 'statut', 'agent_depot', 'date_depot', 'etat_piece', 'numero_piece_deposant',
        'agent_restitution', 'numero_piece_proprietaire', 'jeton_decharge', 'jeton_expire_le',
        'decharge_signee_le', 'date_restitution', 'created_at', 'updated_at',
    ]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Alerte)
class AlerteAdmin(admin.ModelAdmin):
    list_display = ['code', 'type_document', 'nom_proprietaire', 'gravite', 'statut', 'agent', 'created_at']
    list_filter = ['gravite', 'statut']
    search_fields = ['nom_proprietaire', 'type_document']
