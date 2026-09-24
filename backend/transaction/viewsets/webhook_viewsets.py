import hmac
import logging

from django.conf import settings
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from transaction.serializers.webhook_serializer import WebhookSerializer
from transaction.services import ErreurMetier, traiter_notification_paiement

logger = logging.getLogger('klata.paiement')


class WebhookViewSet(viewsets.ViewSet):
    """
    Reçoit les notifications de Genius Pay après chaque paiement.
    Authentifié par le jeton partagé GENIUS_PAY_WEBHOOK_TOKEN (obligatoire).
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'webhook'

    @swagger_auto_schema(request_body=WebhookSerializer)
    @action(detail=False, methods=['post'])
    def genius_pay(self, request):
        attendu = settings.GENIUS_PAY_WEBHOOK_TOKEN
        if not attendu:
            logger.error("Webhook Genius Pay refusé : GENIUS_PAY_WEBHOOK_TOKEN n'est pas configuré.")
            return Response({'erreur': 'Webhook non configuré.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        recu = request.headers.get('X-Genius-Webhook-Token', '')
        if not hmac.compare_digest(recu.encode(), attendu.encode()):
            logger.warning("Webhook Genius Pay : jeton invalide.")
            return Response(
                {'erreur': 'Jeton de sécurité invalide ou manquant.'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        serializer = WebhookSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data

        if donnees['statut'] == 'PENDING':
            return Response({'message': 'Paiement en cours, rien à faire'}, status=status.HTTP_200_OK)

        try:
            trouve, message = traiter_notification_paiement(
                donnees['reference'], donnees['statut'] == 'SUCCESS', donnees['montant']
            )
        except ErreurMetier as exc:
            logger.error("Webhook Genius Pay rejeté (%s) : %s", donnees['reference'], exc)
            return Response({'erreur': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if not trouve:
            return Response({'erreur': message}, status=status.HTTP_404_NOT_FOUND)
        return Response({'message': message}, status=status.HTTP_200_OK)
