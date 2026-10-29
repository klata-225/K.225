from django.contrib import admin

from base.fichiers import PhotosPriveesAdmin, vignettes_admin
from document.models.type_document import TypeDocument
from document.models.trouver import DeclarationDecouverte
from document.models.perdu import DeclarationPerte


@admin.register(TypeDocument)
class TypeDocumentAdmin(admin.ModelAdmin):
    list_display = ['nom', 'slug', 'montant_recompense', 'montant_inventeur', 'part_police', 'commission_klata', 'active']
    list_filter = ['active']
    search_fields = ['nom', 'slug']


@admin.register(DeclarationDecouverte)
class DeclarationDecouverteAdmin(PhotosPriveesAdmin, admin.ModelAdmin):
    list_display = ['type_document', 'nom_sur_document', 'inventeur', 'lieu_decouverte',
                    'date_decouverte', 'frais_payes', 'statut', 'active']
    list_filter = ['statut', 'type_document', 'frais_payes', 'active']
    search_fields = ['nom_sur_document', 'lieu_decouverte', 'inventeur__telephone']
    readonly_fields = ['numero_normalise', 'nom_normalise', 'created_at', 'updated_at', 'photos']
    raw_id_fields = ['inventeur']

    @admin.display(description="Photos de la pièce trouvée")
    def photos(self, decouverte):
        return vignettes_admin(decouverte.photo_document, decouverte.photo_document_verso)


@admin.register(DeclarationPerte)
class DeclarationPerteAdmin(PhotosPriveesAdmin, admin.ModelAdmin):
    list_display = ['type_document', 'nom_proprietaire', 'perdant', 'telephone_contact',
                    'lieu_perte', 'date_perte', 'statut', 'active']
    list_filter = ['statut', 'type_document', 'active']
    search_fields = ['nom_proprietaire', 'lieu_perte', 'perdant__telephone', 'telephone_contact']
    readonly_fields = ['numero_normalise', 'nom_normalise', 'created_at', 'updated_at', 'photos']
    raw_id_fields = ['perdant']

    @admin.display(description="Photos de la pièce d'identité")
    def photos(self, perte):
        return vignettes_admin(perte.piece_identite_recto, perte.piece_identite_verso)
