from django.contrib import admin
from backend.document.models.type_document import TypeDocument
from backend.document.models.trouver import DeclarationDecouverte
from backend.document.models.perdu import DeclarationPerte


@admin.register(TypeDocument)
class TypeDocumentAdmin(admin.ModelAdmin):
    list_display = ['nom', 'description', 'active', 'created_at']
    list_filter = ['active']
    search_fields = ['nom']


@admin.register(DeclarationDecouverte)
class DeclarationDecouverteAdmin(admin.ModelAdmin):
    list_display = ['type_document', 'inventeur', 'lieu_decouverte',
                    'date_decouverte', 'statut', 'active']
    list_filter = ['statut', 'type_document', 'active']
    search_fields = ['nom_sur_document', 'lieu_decouverte']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(DeclarationPerte)
class DeclarationPerteAdmin(admin.ModelAdmin):
    list_display = ['type_document', 'nom_proprietaire',
                    'lieu_perte', 'date_perte', 'statut', 'active']
    list_filter = ['statut', 'type_document', 'active']
    search_fields = ['nom_proprietaire', 'lieu_perte']
    readonly_fields = ['created_at', 'updated_at']