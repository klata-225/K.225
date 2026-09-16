from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from backend.transaction.models.transaction import Transaction
from backend.transaction.serializers.transaction_serializer import TransactionSerializer


class TransactionViewSet(viewsets.ModelViewSet):
    """
    Gère le séquestre de la récompense
    payée par le perdant.
    """
    serializer_class = TransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Transaction.objects.none()
        if self.request.user.is_anonymous:
            return Transaction.objects.none()
        return Transaction.objects.filter(
            active=True
        ).filter(
            perdant=self.request.user
        ) | Transaction.objects.filter(
            inventeur=self.request.user,
            active=True
        )

    @action(detail=True, methods=['post'],
            permission_classes=[permissions.IsAuthenticated])
    def initier_sequestre(self, request, pk=None):
        """
        Le perdant initie le paiement
        de la récompense en séquestre.
        """
        transaction = self.get_object()

        if transaction.statut != 'en_attente':
            return Response(
                {'erreur': 'Transaction déjà traitée'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # TODO: Appeler Genius Pay ici
        lien_paiement = f"https://geniuspay.ci/sequestre/{transaction.id}"
        reference = f"GP-SEQ-{transaction.id}-2026"

        transaction.lien_paiement = lien_paiement
        transaction.reference_genius = reference
        # Le statut reste 'en_attente' jusqu'à la confirmation de Genius Pay
        transaction.save()

        return Response({
            'lien_paiement': lien_paiement,
            'reference': reference,
            'montant': transaction.montant_recompense,
            'message': 'Procédez au paiement de la récompense'
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'],
            permission_classes=[permissions.IsAdminUser])
    def liberer(self, request, pk=None):
        """
        Admin libère le séquestre
        après finalisation au commissariat.
        """
        transaction = self.get_object()

        if transaction.statut != 'en_sequestre':
            return Response(
                {'erreur': 'Le séquestre n\'est pas encore payé'},
                status=status.HTTP_400_BAD_REQUEST
            )

        transaction.statut = 'libere'
        transaction.date_liberation = timezone.now()
        transaction.save()

        return Response({
            'message': 'Séquestre libéré à l\'inventeur ✅',
            'montant_inventeur': transaction.montant_inventeur,
            'date_liberation': transaction.date_liberation
        }, status=status.HTTP_200_OK)