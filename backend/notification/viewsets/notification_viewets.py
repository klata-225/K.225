from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from notification.models.notification import Notification
from notification.serializers.notification_serializers import NotificationSerializer


class NotificationViewSet(mixins.ListModelMixin,
                          mixins.RetrieveModelMixin,
                          viewsets.GenericViewSet):
    """
    Notifications de l'utilisateur connecté (lecture seule).
    Les notifications sont créées par le système, jamais par l'API.
    """
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Notification.objects.none()
        return Notification.objects.filter(
            destinataire=self.request.user,
            active=True
        )

    @action(detail=True, methods=['post'])
    def marquer_lu(self, request, pk=None):
        """
        Marque une notification comme lue.
        """
        notification = self.get_object()
        notification.is_read = True
        notification.save(update_fields=['is_read', 'updated_at'])

        return Response({
            'message': 'Notification marquée comme lue'
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def tout_marquer_lu(self, request):
        """
        Marque toutes les notifications comme lues.
        """
        nombre = self.get_queryset().filter(is_read=False).update(is_read=True)

        return Response({
            'message': 'Toutes les notifications marquées comme lues',
            'nombre': nombre,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'])
    def non_lues(self, request):
        """
        Retourne uniquement les notifications non lues.
        """
        notifications = self.get_queryset().filter(is_read=False)
        serializer = self.get_serializer(notifications, many=True)

        return Response({
            'nombre': notifications.count(),
            'notifications': serializer.data
        }, status=status.HTTP_200_OK)
