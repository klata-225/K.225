from rest_framework import serializers
from backend.notification.models.notification import Notification


class NotificationSerializer(serializers.ModelSerializer):

    class Meta:
        model = Notification
        fields = [
            'id',
            'destinataire',
            'titre',
            'message',
            'type_notif',
            'canal',
            'is_read',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'destinataire',  # assigné automatiquement
            'type_notif',    # défini par le système
            'canal',         # défini par le système
            'created_at',
        ]