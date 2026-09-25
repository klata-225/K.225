from django.contrib import admin, messages
from django.utils import timezone
from django.contrib.auth.admin import UserAdmin
from compte.models import CodeOTP, Compte


@admin.register(Compte)
class CompteAdmin(UserAdmin):

    list_display = [
        'telephone',
        'first_name',
        'last_name',
        'type_compte',
        'is_verified',
        'identite_verifiee',
        'risque',
        'is_staff',
        'date_joined'
    ]
    list_filter = ['type_compte', 'is_verified', 'identite_verifiee', 'is_staff', 'is_active']
    actions = ['valider_identite']
    search_fields = ['telephone', 'first_name', 'last_name']
    ordering = ['-date_joined']
    readonly_fields = ['date_joined', 'last_login', 'identite_verifiee_le']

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
                'type_compte',
                'ville',
                'adresse',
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
            'fields': ('telephone', 'type_compte', 'usable_password', 'password1', 'password2'),
        }),
    )


@admin.register(CodeOTP)
class CodeOTPAdmin(admin.ModelAdmin):
    """Suivi des envois de codes (abus, numéros bloqués). Consultation seulement."""
    list_display = ['telephone', 'created_at', 'tentatives', 'utilise', 'expire_le']
    list_filter = ['utilise']
    search_fields = ['telephone']
    readonly_fields = ['telephone', 'type_compte', 'code_hash', 'expire_le', 'tentatives', 'utilise', 'created_at']

    def has_add_permission(self, request):
        return False
