from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from backend.notification.models.notification import Notification
from backend.notification.serializers.notification_serializers import NotificationSerializer


class NotificationViewSet(viewsets.ModelViewSet):
    """
    Gère les notifications de l'utilisateur connecté.
    """
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Notification.objects.none()
        if self.request.user.is_anonymous:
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
        notification.save()

        return Response({
            'message': 'Notification marquée comme lue ✅'
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def tout_marquer_lu(self, request):
        """
        Marque toutes les notifications comme lues.
        """
        self.get_queryset().update(is_read=True)

        return Response({
            'message': 'Toutes les notifications marquées comme lues ✅'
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