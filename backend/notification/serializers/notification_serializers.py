from rest_framework import serializers
from notification.models.notification import Notification


class NotificationSerializer(serializers.ModelSerializer):

    class Meta:
        model = Notification
        fields = [
            'id',
            'titre',
            'message',
            'type_notif',
            'canal',
            'is_read',
            'created_at',
        ]
        read_only_fields = fields
