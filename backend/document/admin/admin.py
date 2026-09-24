from django.contrib import admin
from document.models.type_document import TypeDocument
from document.models.trouver import DeclarationDecouverte
from document.models.perdu import DeclarationPerte


@admin.register(TypeDocument)
class TypeDocumentAdmin(admin.ModelAdmin):
    list_display = ['nom', 'slug', 'montant_recompense', 'commission_klata', 'active']
    list_filter = ['active']
    search_fields = ['nom', 'slug']


@admin.register(DeclarationDecouverte)
class DeclarationDecouverteAdmin(admin.ModelAdmin):
    list_display = ['type_document', 'nom_sur_document', 'inventeur', 'lieu_decouverte',
                    'date_decouverte', 'frais_payes', 'statut', 'active']
    list_filter = ['statut', 'type_document', 'frais_payes', 'active']
    search_fields = ['nom_sur_document', 'numero_document', 'lieu_decouverte', 'inventeur__telephone']
    readonly_fields = ['numero_normalise', 'nom_normalise', 'created_at', 'updated_at']
    raw_id_fields = ['inventeur']


@admin.register(DeclarationPerte)
class DeclarationPerteAdmin(admin.ModelAdmin):
    list_display = ['type_document', 'nom_proprietaire', 'perdant', 'telephone_contact',
                    'lieu_perte', 'date_perte', 'statut', 'active']
    list_filter = ['statut', 'type_document', 'active']
    search_fields = ['nom_proprietaire', 'numero_document', 'lieu_perte', 'perdant__telephone', 'telephone_contact']
    readonly_fields = ['numero_normalise', 'nom_normalise', 'created_at', 'updated_at']
    raw_id_fields = ['perdant']
