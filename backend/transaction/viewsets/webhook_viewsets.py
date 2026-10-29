import hmac
import json
import logging

from django.conf import settings
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from transaction import jeko
from transaction.models import ReferencePaiement
from transaction.paiement import ErreurPaiement, verifier_paiement
from transaction.serializers.webhook_serializer import WebhookSerializer
from transaction.services import ErreurMetier, traiter_notification_paiement

logger = logging.getLogger('klata.paiement')


class WebhookViewSet(viewsets.ViewSet):
    """
    Notifications des paiements.
    - jeko : webhook Jèko, signé (Jeko-Signature) ;
    - genius_pay : notifications à jeton partagé GENIUS_PAY_WEBHOOK_TOKEN, gardées
      pour les tests (sans jeton configuré, la route répond 503).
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

    @swagger_auto_schema(auto_schema=None)
    @action(detail=False, methods=['post'])
    def jeko(self, request):
        """
        Webhook Jèko (un seul pour toute l'entreprise : il reçoit aussi les paiements
        étrangers à KLATA, acquittés sans effet). Le corps ne sert qu'à retrouver la
        demande de paiement : son statut et son montant sont relus chez Jèko.
        Jèko désactive le webhook après 15 échecs de suite : toute notification
        authentique et lisible reçoit donc 200, même si elle est ignorée.
        """
        if not settings.JEKO_WEBHOOK_SECRET:
            logger.error("Webhook Jèko refusé : JEKO_WEBHOOK_SECRET n'est pas configuré.")
            return Response({'erreur': 'Webhook non configuré.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if not jeko.signature_valide(request.body, request.headers.get('Jeko-Signature', '')):
            logger.warning("Webhook Jèko : signature invalide.")
            return Response({'erreur': 'Signature invalide.'}, status=status.HTTP_401_UNAUTHORIZED)

        evenement = request.headers.get('Jeko-Event', '')
        try:
            donnees = json.loads(request.body)
        except ValueError:
            logger.error("Webhook Jèko %s : corps illisible.", evenement)
            return Response({'message': 'Corps illisible, ignoré'})
        if evenement != 'TRANSACTION_COMPLETED' or donnees.get('transactionType') != 'payment':
            return Response({'message': f'Événement {evenement or "?"} ignoré'})

        details = donnees.get('transactionDetails') or {}
        ref = None
        if details.get('id'):
            ref = ReferencePaiement.objects.filter(id_prestataire=details['id']).first()
        if ref is None and details.get('reference'):
            ref = ReferencePaiement.objects.filter(reference=details['reference']).exclude(id_prestataire='').first()
        if ref is None:
            logger.info("Webhook Jèko : transaction %s étrangère à KLATA, ignorée.", donnees.get('id'))
            return Response({'message': 'Paiement inconnu de KLATA, ignoré'})

        try:
            statut = verifier_paiement(ref)
        except ErreurPaiement:
            # Jèko injoignable : il retentera, et la tâche planifiée relira la demande
            return Response({'erreur': 'Vérification impossible, réessayez.'},
                            status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ErreurMetier as exc:
            logger.error("Webhook Jèko rejeté (%s) : %s", ref.reference, exc)
            return Response({'message': 'Paiement en anomalie, signalé'})
        return Response({'message': f'Paiement {ref.reference} : {statut}'})
