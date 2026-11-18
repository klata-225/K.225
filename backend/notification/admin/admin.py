from django.contrib import admin
from unfold.admin import ModelAdmin
from notification.models import EnvoiSMS, Notification

# Register your models here.


@admin.register(Notification)
class NotificationAdmin(ModelAdmin):
    list_display = [
        'destinataire',
        'type_notif',
        'canal',
        'is_read',
        'created_at'
    ]
    list_filter = ['type_notif', 'canal', 'is_read']
    search_fields = ['destinataire__telephone', 'titre']
    readonly_fields = ['created_at', 'updated_at']

@admin.register(EnvoiSMS)
class EnvoiSMSAdmin(ModelAdmin):
    """Suivi des SMS : filtrer sur « Abandonné » pour repérer un prestataire en panne."""
    list_display = ['telephone', 'statut', 'tentatives', 'prochain_essai', 'envoye_le', 'created_at']
    list_filter = ['statut']
    search_fields = ['telephone']
    readonly_fields = ['telephone', 'texte', 'statut', 'tentatives', 'prochain_essai', 'derniere_erreur',
                       'envoye_le', 'created_at']

    def has_add_permission(self, request):
        return False
