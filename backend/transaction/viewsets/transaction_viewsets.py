from django.db.models import Q
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from transaction import services
from transaction.genius_pay import ErreurPaiement, initier_paiement, nouvelle_reference
from transaction.models.transaction import Transaction
from transaction.serializers.transaction_serializer import (
    ConfirmationRemiseSerializer,
    ReclamationSerializer,
    TransactionSerializer,
)


def erreur(message, code=status.HTTP_400_BAD_REQUEST):
    return Response({'erreur': message}, status=code)


class TransactionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Dossiers de restitution, du point de vue des deux parties :
    1. le propriétaire réclame une pièce trouvée (reclamer) ;
    2. la personne qui l'a trouvée accorde ou refuse l'accès ;
    3. le propriétaire paie la récompense en séquestre (initier_sequestre) ;
    4. remise confirmée des deux côtés, puis libération par l'administration.
    Lecture seule : les changements passent par ces actions.
    """
    serializer_class = TransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Transaction.objects.none()
        queryset = Transaction.objects.filter(active=True).select_related(
            'declaration_perte__type_document', 'declaration_decouverte__type_document'
        )
        if self.request.user.is_staff:
            return queryset
        return queryset.filter(Q(perdant=self.request.user) | Q(inventeur=self.request.user))

    @swagger_auto_schema(request_body=ReclamationSerializer, responses={201: TransactionSerializer})
    @action(detail=False, methods=['post'])
    def reclamer(self, request):
        """
        « C'est ma pièce » : demande l'accès à une pièce trouvée.
        """
        serializer = ReclamationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            dossier = services.reclamer(
                request.user,
                serializer.validated_data['decouverte'],
                perte=serializer.validated_data.get('declaration_perte'),
                infos=serializer.infos_perte(),
            )
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response(self.get_serializer(dossier).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def accorder_acces(self, request, pk=None):
        """
        La personne qui a trouvé la pièce ouvre l'accès au demandeur.
        """
        return self._repondre(request, accorder=True)

    @action(detail=True, methods=['post'])
    def refuser_acces(self, request, pk=None):
        """
        La personne qui a trouvé la pièce indique qu'elle n'est pas au demandeur.
        """
        return self._repondre(request, accorder=False)

    def _repondre(self, request, accorder):
        dossier = self.get_object()
        try:
            dossier = services.repondre_acces(dossier.pk, request.user, accorder)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response(self.get_serializer(dossier).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def annuler(self, request, pk=None):
        """
        Le demandeur retire sa demande tant qu'elle n'a pas reçu de réponse.
        """
        dossier = self.get_object()
        try:
            services.annuler_demande(dossier.pk, request.user)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'])
    def initier_sequestre(self, request, pk=None):
        """
        Le perdant initie le paiement de la récompense en séquestre.
        """
        sequestre = self.get_object()
        if sequestre.perdant_id != request.user.pk:
            raise PermissionDenied("Seul le propriétaire du document peut payer la récompense.")
        if sequestre.statut not in ('en_attente', 'echoue'):
            return erreur('Transaction déjà traitée')

        reference = nouvelle_reference('SEQ')
        try:
            lien = initier_paiement(
                reference, sequestre.montant_recompense, request.user.telephone,
                f"Récompense KLATA - transaction {sequestre.pk}",
            )
            sequestre = services.preparer_paiement_sequestre(sequestre, reference, lien)
        except ErreurPaiement as exc:
            return erreur(str(exc), status.HTTP_503_SERVICE_UNAVAILABLE)
        except services.ErreurMetier as exc:
            return erreur(str(exc))

        return Response({
            'lien_paiement': sequestre.lien_paiement,
            'montant': sequestre.montant_recompense,
            'message': 'Procédez au paiement de la récompense'
        }, status=status.HTTP_200_OK)

    @swagger_auto_schema(request_body=ConfirmationRemiseSerializer)
    @action(detail=True, methods=['post'])
    def confirmer_remise(self, request, pk=None):
        """
        L'inventeur confirme la remise avec le code donné par le perdant.
        """
        sequestre = self.get_object()
        serializer = ConfirmationRemiseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            sequestre = services.confirmer_remise(
                sequestre.pk, request.user, serializer.validated_data['code_restitution']
            )
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response(self.get_serializer(sequestre).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def confirmer_reception(self, request, pk=None):
        """
        Le perdant confirme avoir récupéré son document.
        """
        sequestre = self.get_object()
        try:
            sequestre = services.confirmer_reception(sequestre.pk, request.user)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response(self.get_serializer(sequestre).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'],
            permission_classes=[permissions.IsAdminUser])
    def liberer(self, request, pk=None):
        """
        L'administration libère la récompense à l'inventeur
        après confirmation de la remise par les deux parties.
        """
        sequestre = self.get_object()
        try:
            sequestre = services.liberer(sequestre.pk)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({
            'message': "Séquestre libéré à l'inventeur",
            'montant_inventeur': sequestre.montant_inventeur,
            'date_liberation': sequestre.date_liberation
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'],
            permission_classes=[permissions.IsAdminUser])
    def rembourser(self, request, pk=None):
        """
        L'administration rembourse le perdant (document jamais remis, litige).
        """
        sequestre = self.get_object()
        try:
            sequestre = services.rembourser(sequestre.pk)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({
            'message': 'Récompense remboursée au perdant',
            'montant_recompense': sequestre.montant_recompense,
        }, status=status.HTTP_200_OK)
