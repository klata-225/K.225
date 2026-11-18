from django.contrib import admin, messages
from unfold.admin import ModelAdmin
from django.utils import timezone
from django.contrib.auth.admin import GroupAdmin as BaseGroupAdmin, UserAdmin
from django.contrib.auth.models import Group
from unfold.forms import AdminPasswordChangeForm

from base.affichage_admin import pastille, personne
from base.fichiers import PhotosPriveesAdmin, vignettes_admin
from compte.models import CodeOTP, Compte, Consentement


@admin.register(Compte)
class CompteAdmin(PhotosPriveesAdmin, UserAdmin, ModelAdmin):

    change_password_form = AdminPasswordChangeForm

    # Liste façon prototype : une cellule « citoyen », des étiquettes en clair
    list_display = ['citoyen', 'numero', 'identite', 'risque', 'role', 'date_joined']
    list_display_links = ['citoyen']
    search_help_text = 'Rechercher par numéro, prénom ou nom'
    list_per_page = 25

    @admin.display(description='Citoyen', ordering='last_name')
    def citoyen(self, compte):
        return personne(f'{compte.first_name} {compte.last_name}'.strip(), compte.telephone)

    @admin.display(description='Numéro', ordering='is_verified')
    def numero(self, compte):
        return pastille('Vérifié', 'ok') if compte.is_verified else pastille('Non vérifié', 'attente')

    @admin.display(description="Pièce d'identité", ordering='identite_verifiee')
    def identite(self, compte):
        if compte.identite_verifiee:
            return pastille('Vérifiée', 'ok')
        if compte.piece_identite_recto:
            return pastille('En vérification', 'attente')
        return pastille('Non envoyée', 'neutre')

    @admin.display(description='Rôle', ordering='is_staff')
    def role(self, compte):
        if compte.is_superuser:
            return pastille('Administrateur', 'navy')
        if compte.is_staff:
            return pastille('Équipe KLATA', 'bleu')
        return pastille('Citoyen', 'neutre')
    list_filter = ['is_verified', 'identite_verifiee', 'is_staff', 'is_active']
    actions = ['valider_identite']
    search_fields = ['telephone', 'first_name', 'last_name']
    ordering = ['-date_joined']
    readonly_fields = ['date_joined', 'last_login', 'identite_verifiee_le', 'photos_piece_identite']

    @admin.display(description="Photos de la pièce d'identité")
    def photos_piece_identite(self, compte):
        return vignettes_admin(compte.piece_identite_recto, compte.piece_identite_verso)

    @admin.display(description="Risque")
    def risque(self, compte):
        from transaction.risque import SEUIL_A_SURVEILLER, evaluer
        score, raisons = evaluer(compte)
        if not raisons:
            return pastille('Aucun', 'ok')
        return pastille(f"{score} · {'; '.join(raisons)}", 'erreur' if score >= SEUIL_A_SURVEILLER else 'attente')

    @admin.action(description="Valider la pièce d'identité (après comparaison des photos)")
    def valider_identite(self, request, queryset):
        sans_photos = queryset.filter(piece_identite_recto='') | queryset.filter(piece_identite_recto__isnull=True)
        for compte in sans_photos:
            self.message_user(request, f"{compte} : aucune photo de pièce d'identité.", messages.WARNING)
        nombre = queryset.exclude(pk__in=sans_photos.values('pk')).update(
            identite_verifiee=True, identite_verifiee_le=timezone.now(),
        )
        self.message_user(request, f"{nombre} identité(s) validée(s).")

    fieldsets = (
        (None, {'fields': ('telephone', 'password')}),
        ('Identité', {'fields': ('first_name', 'last_name', 'email')}),
        ('Infos KLATA', {
            'fields': (
                'ville',
                'adresse',
                'photos_piece_identite',
                'piece_identite_recto',
                'piece_identite_verso',
                'is_verified',
                'identite_verifiee',
                'identite_verifiee_le',
            )
        }),
        ('Permissions', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
        ('Dates', {'fields': ('last_login', 'date_joined')}),
    )

    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': ('telephone', 'usable_password', 'password1', 'password2'),
        }),
    )


@admin.register(CodeOTP)
class CodeOTPAdmin(ModelAdmin):
    """Suivi des envois de codes (abus, numéros bloqués). Consultation seulement."""
    list_display = ['telephone', 'usage', 'created_at', 'tentatives', 'utilise', 'expire_le']
    list_filter = ['utilise', 'usage']
    search_fields = ['telephone']
    readonly_fields = ['telephone', 'usage', 'code_hash', 'expire_le', 'tentatives', 'utilise', 'created_at']

    def has_add_permission(self, request):
        return False


@admin.register(Consentement)
class ConsentementAdmin(ModelAdmin):
    """Preuves d'accord aux conditions d'utilisation. Consultation seulement."""
    list_display = ['compte', 'version', 'accepte_le', 'adresse_ip']
    list_filter = ['version']
    search_fields = ['compte__telephone']
    readonly_fields = ['compte', 'version', 'accepte_le', 'adresse_ip']

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


# Groupes : même apparence que le reste du back-office
admin.site.unregister(Group)


@admin.register(Group)
class GroupAdmin(BaseGroupAdmin, ModelAdmin):
    pass
