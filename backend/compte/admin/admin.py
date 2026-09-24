from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from compte.models.compte import Compte


@admin.register(Compte)
class CompteAdmin(UserAdmin):

    list_display = [
        'telephone',
        'first_name',
        'last_name',
        'type_compte',
        'is_verified',
        'is_staff',
        'date_joined'
    ]
    list_filter = ['type_compte', 'is_verified', 'is_staff', 'is_active']
    search_fields = ['telephone', 'first_name', 'last_name']
    ordering = ['-date_joined']
    readonly_fields = ['date_joined', 'last_login', 'otp_expires', 'otp_envoye_le', 'otp_tentatives']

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
                'otp_expires',
                'otp_envoye_le',
                'otp_tentatives',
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
