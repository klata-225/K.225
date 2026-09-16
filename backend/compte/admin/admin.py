from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from backend.compte.models.compte import Compte


@admin.register(Compte)
class CompteAdmin(UserAdmin):

    list_display = [
        'username',
        'telephone',
        'type_compte',
        'is_verified',
        'is_staff',
        'date_joined'
    ]
    list_filter = ['type_compte', 'is_verified', 'is_staff']
    search_fields = ['username', 'telephone']
    readonly_fields = ['date_joined', 'last_login']

    fieldsets = UserAdmin.fieldsets + (
        ('Infos KLATA', {
            'fields': (
                'telephone',
                'type_compte',
                'ville',
                'photo_profil',
                'is_verified',
                'otp_code',
                'otp_expires'
            )
        }),
    )

    add_fieldsets = UserAdmin.add_fieldsets + (
        ('Infos KLATA', {
            'fields': (
                'telephone',
                'type_compte',
            )
        }),
    )