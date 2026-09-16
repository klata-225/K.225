from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from backend.transaction.models.paiement_declaration import PaiementDeclaration
from backend.transaction.models.transaction import Transaction
from backend.transaction.serializers.webhook_serializer import WebhookSerializer


class WebhookViewSet(viewsets.ViewSet):
    """
    Reçoit les notifications de Genius Pay
    après chaque paiement effectué.
    """
    permission_classes = [permissions.AllowAny]

    @action(detail=False, methods=['post'])
    def genius_pay(self, request):
        import os
        from django.conf import settings

        # Vérification optionnelle du token de sécurité si configuré dans l'environnement/settings
        expected_token = getattr(settings, 'GENIUS_PAY_WEBHOOK_TOKEN', os.environ.get('GENIUS_PAY_WEBHOOK_TOKEN'))
        if expected_token:
            token = request.headers.get('X-Genius-Webhook-Token')
            if token != expected_token:
                return Response(
                    {'erreur': 'Jeton de sécurité invalide ou manquant.'},
                    status=status.HTTP_401_UNAUTHORIZED
                )

        serializer = WebhookSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        reference = serializer.validated_data['reference']
        statut    = serializer.validated_data['statut']

        # Cherche dans PaiementDeclaration (100 FCFA)
        try:
            paiement = PaiementDeclaration.objects.get(
                reference_genius=reference
            )
            if statut == 'SUCCESS':
                paiement.statut = 'paye'
            else:
                paiement.statut = 'echoue'
            paiement.save()

            return Response(
                {'message': 'Paiement déclaration mis à jour'},
                status=status.HTTP_200_OK
            )
        except PaiementDeclaration.DoesNotExist:
            pass

        # Cherche dans Transaction (séquestre)
        try:
            transaction = Transaction.objects.get(
                reference_genius=reference
            )
            if statut == 'SUCCESS':
                transaction.statut = 'en_sequestre'
            else:
                transaction.statut = 'echoue'
            transaction.save()

            return Response(
                {'message': 'Transaction séquestre mise à jour'},
                status=status.HTTP_200_OK
            )
        except Transaction.DoesNotExist:
            pass

        return Response(
            {'erreur': 'Référence introuvable'},
            status=status.HTTP_404_NOT_FOUND
        )