import json
import logging

from django.conf import settings
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from transaction.models import ReferencePaiement
from transaction.paiement import en_francs, signature_valide
from transaction.services import ErreurMetier, traiter_notification_paiement

logger = logging.getLogger('klata.paiement')


class WebhookViewSet(viewsets.ViewSet):
    """
    Reçoit les notifications de Jèko à la fin de chaque transaction.
    Authentifié par la signature Jeko-Signature (HMAC-SHA256 du corps brut,
    secret JEKO_WEBHOOK_SECRET obligatoire).

    Jèko désactive un webhook après quinze échecs de suite : on répond 200 à tout
    ce qui ne concerne pas KLATA (autre événement, transfert, référence inconnue).
    Les échecs de paiement n'arrivent pas ici (voir services.verifier_paiements_en_attente).
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'webhook'

    @swagger_auto_schema(auto_schema=None)
    @action(detail=False, methods=['post'])
    def jeko(self, request):
        if not settings.JEKO_WEBHOOK_SECRET:
            logger.error("Webhook Jèko refusé : JEKO_WEBHOOK_SECRET n'est pas configuré.")
            return Response({'erreur': 'Webhook non configuré.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        # Signature vérifiée sur le corps brut, avant toute lecture du JSON
        corps = request.body
        if not signature_valide(corps, request.headers.get('Jeko-Signature', '')):
            logger.warning("Webhook Jèko : signature invalide.")
            return Response({'erreur': 'Signature invalide ou manquante.'}, status=status.HTTP_401_UNAUTHORIZED)

        try:
            donnees = json.loads(corps)
            evenement = request.headers.get('Jeko-Event', '')
            # Corps = la transaction, sans enveloppe. Les transferts viendront avec les retraits automatiques.
            if evenement != 'TRANSACTION_COMPLETED' or donnees.get('transactionType') != 'payment':
                return Response({'message': 'Événement ignoré'}, status=status.HTTP_200_OK)
            statut = donnees.get('status')
            if statut not in ('success', 'error'):
                return Response({'message': 'Paiement en cours, rien à faire'}, status=status.HTTP_200_OK)
            details = donnees.get('transactionDetails') or {}
            montant = en_francs(donnees['amount']['amount'])
        except (ValueError, TypeError, KeyError, AttributeError):
            logger.error("Webhook Jèko : corps illisible.")
            return Response({'erreur': 'Corps invalide.'}, status=status.HTTP_400_BAD_REQUEST)

        reference = details.get('reference') or ''
        if not reference and details.get('id'):
            ref = ReferencePaiement.objects.filter(identifiant_prestataire=details['id']).first()
            reference = ref.reference if ref else ''

        try:
            trouve, message = traiter_notification_paiement(reference, statut == 'success', montant)
        except ErreurMetier as exc:
            logger.error("Webhook Jèko rejeté (%s) : %s", reference, exc)
            return Response({'erreur': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if not trouve:
            logger.error("Webhook Jèko : référence inconnue %r.", reference)
        return Response({'message': message}, status=status.HTTP_200_OK)
