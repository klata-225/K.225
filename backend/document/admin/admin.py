from django.contrib import admin
from unfold.admin import ModelAdmin

from base.affichage_admin import document, lieu_et_date, pastille, personne, texte_fort
from base.fichiers import PhotosPriveesAdmin, vignettes_admin
from document.models.type_document import TypeDocument
from document.models.trouver import DeclarationDecouverte
from document.models.perdu import DeclarationPerte


@admin.register(TypeDocument)
class TypeDocumentAdmin(ModelAdmin):
    list_display = ['nom', 'slug', 'montant_recompense', 'montant_inventeur', 'part_police', 'commission_klata', 'prix_pack', 'active']
    list_filter = ['active']
    search_fields = ['nom', 'slug']


@admin.register(DeclarationDecouverte)
class DeclarationDecouverteAdmin(PhotosPriveesAdmin, ModelAdmin):
    # Liste façon prototype
    list_display = ['document', 'nom_ecrit', 'inventeur_cellule', 'lieu', 'activation', 'etat']
    list_display_links = ['document']
    list_select_related = ['type_document', 'inventeur']
    search_help_text = 'Rechercher par nom écrit sur le document, lieu ou numéro de l’inventeur'
    list_per_page = 25

    TONS = {'en_attente': 'bleu', 'matche': 'ok', 'cloture': 'neutre'}

    @admin.display(description='Document', ordering='type_document')
    def document(self, d):
        return document(str(d.type_document), 'vert', 'task_alt')

    @admin.display(description='Nom écrit sur le document', ordering='nom_sur_document')
    def nom_ecrit(self, d):
        return texte_fort(d.nom_sur_document)

    @admin.display(description='Inventeur', ordering='inventeur__telephone')
    def inventeur_cellule(self, d):
        compte = d.inventeur
        if not compte:
            return '—'
        return personne(f'{compte.first_name} {compte.last_name}'.strip(), compte.telephone)

    @admin.display(description='Trouvé à', ordering='date_decouverte')
    def lieu(self, d):
        return lieu_et_date(d.lieu_decouverte, d.date_decouverte)

    @admin.display(description='Annonce', ordering='frais_payes')
    def activation(self, d):
        return pastille('Activée', 'ok') if d.frais_payes else pastille('Non activée', 'navy')

    @admin.display(description='Statut', ordering='statut')
    def etat(self, d):
        if not d.active:
            return pastille('Désactivée', 'neutre')
        return pastille(d.get_statut_display(), self.TONS.get(d.statut, 'neutre'))
    list_filter = ['statut', 'type_document', 'frais_payes', 'active']
    search_fields = ['nom_sur_document', 'lieu_decouverte', 'inventeur__telephone']
    readonly_fields = ['numero_normalise', 'nom_normalise', 'created_at', 'updated_at', 'photos']
    raw_id_fields = ['inventeur']

    @admin.display(description="Photos de la pièce trouvée")
    def photos(self, decouverte):
        return vignettes_admin(decouverte.photo_document, decouverte.photo_document_verso)


@admin.register(DeclarationPerte)
class DeclarationPerteAdmin(PhotosPriveesAdmin, ModelAdmin):
    # Liste façon prototype
    list_display = ['document', 'proprietaire', 'contact', 'lieu', 'etat']
    list_display_links = ['document']
    list_select_related = ['type_document', 'perdant']
    search_help_text = 'Rechercher par nom du propriétaire, lieu ou numéro'
    list_per_page = 25

    TONS = {'en_recherche': 'bleu', 'match_trouve': 'ok', 'en_verification': 'attente', 'confirme': 'ok', 'cloture': 'neutre'}

    @admin.display(description='Document', ordering='type_document')
    def document(self, p):
        return document(str(p.type_document), 'orange', 'search')

    @admin.display(description='Nom du propriétaire', ordering='nom_proprietaire')
    def proprietaire(self, p):
        return texte_fort(p.nom_proprietaire)

    @admin.display(description='Contact', ordering='telephone_contact')
    def contact(self, p):
        compte = p.perdant
        if compte:
            return personne(f'{compte.first_name} {compte.last_name}'.strip(), compte.telephone)
        return personne('Sans compte', p.telephone_contact)

    @admin.display(description='Perdu à', ordering='date_perte')
    def lieu(self, p):
        return lieu_et_date(p.lieu_perte, p.date_perte)

    @admin.display(description='Statut', ordering='statut')
    def etat(self, p):
        if not p.active:
            return pastille('Désactivée', 'neutre')
        return pastille(p.get_statut_display(), self.TONS.get(p.statut, 'neutre'))
    list_filter = ['statut', 'type_document', 'active']
    search_fields = ['nom_proprietaire', 'lieu_perte', 'perdant__telephone', 'telephone_contact']
    readonly_fields = ['numero_normalise', 'nom_normalise', 'created_at', 'updated_at', 'photos']
    raw_id_fields = ['perdant']

    @admin.display(description="Photos de la pièce d'identité")
    def photos(self, perte):
        return vignettes_admin(perte.piece_identite_recto, perte.piece_identite_verso)
