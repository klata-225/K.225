from django.contrib import admin
from notification.models.notification import Notification

# Register your models here.


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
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