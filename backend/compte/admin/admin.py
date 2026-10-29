from django.contrib import admin, messages
from django.utils import timezone
from django.contrib.auth.admin import UserAdmin

from base.fichiers import PhotosPriveesAdmin, vignettes_admin
from compte.models import CodeOTP, Compte, Consentement


@admin.register(Compte)
class CompteAdmin(PhotosPriveesAdmin, UserAdmin):

    list_display = [
        'telephone',
        'first_name',
        'last_name',
        'is_verified',
        'identite_verifiee',
        'risque',
        'is_staff',
        'date_joined'
    ]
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
        from transaction.risque import evaluer
        score, raisons = evaluer(compte)
        return f"{score} — {'; '.join(raisons)}" if raisons else score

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
class CodeOTPAdmin(admin.ModelAdmin):
    """Suivi des envois de codes (abus, numéros bloqués). Consultation seulement."""
    list_display = ['telephone', 'usage', 'created_at', 'tentatives', 'utilise', 'expire_le']
    list_filter = ['utilise', 'usage']
    search_fields = ['telephone']
    readonly_fields = ['telephone', 'usage', 'code_hash', 'expire_le', 'tentatives', 'utilise', 'created_at']

    def has_add_permission(self, request):
        return False


@admin.register(Consentement)
class ConsentementAdmin(admin.ModelAdmin):
    """Preuves d'accord aux conditions d'utilisation. Consultation seulement."""
    list_display = ['compte', 'version', 'accepte_le', 'adresse_ip']
    list_filter = ['version']
    search_fields = ['compte__telephone']
    readonly_fields = ['compte', 'version', 'accepte_le', 'adresse_ip']

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
