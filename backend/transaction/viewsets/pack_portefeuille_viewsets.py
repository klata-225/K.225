from drf_yasg.utils import swagger_auto_schema
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from base.exceptions import erreur
from transaction import pack, portefeuille, services
from transaction.genius_pay import ErreurPaiement, initier_paiement, nouvelle_reference
from transaction.models import Lot, Retrait
from transaction.serializers.pack_portefeuille_serializers import (
    CreationLotSerializer,
    LotSerializer,
    PortefeuilleSerializer,
    RetraitSerializer,
)


class LotViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    Pack multi-documents du propriétaire : au moins 3 pièces trouvées par la
    même personne, payées en une fois au prix du pack.
    """
    serializer_class = LotSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Lot.objects.none()
        return Lot.objects.filter(perdant=self.request.user).exclude(statut='dissous').prefetch_related('dossiers')

    @swagger_auto_schema(request_body=CreationLotSerializer, responses={201: LotSerializer})
    def create(self, request):
        serializer = CreationLotSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            lot = pack.creer_lot(request.user, serializer.validated_data['dossiers'])
        except pack.ErreurPack as exc:
            return erreur(str(exc))
        return Response(LotSerializer(lot).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def payer(self, request, pk=None):
        """Lien de paiement du pack (un lien récent est réutilisé en cas de double clic)."""
        lot = self.get_object()
        if lot.statut != 'en_attente':
            return erreur("Ce pack n'est plus payable.")
        existant = services.lien_paiement_existant(lot)
        if existant is None:
            reference = nouvelle_reference('PCK')
            try:
                lien = initier_paiement(reference, lot.montant_recompense, request.user.telephone,
                                        f"Pack KLATA - {lot.dossiers.count()} pièces")
                lot = services.preparer_paiement_lot(lot, reference, lien)
            except ErreurPaiement as exc:
                return erreur(str(exc), status.HTTP_503_SERVICE_UNAVAILABLE)
            except services.ErreurMetier as exc:
                return erreur(str(exc))
            lien = lot.lien_paiement
        else:
            lien, reference = existant.lien_paiement, existant.reference
        return Response({'lien_paiement': lien, 'reference': reference, 'montant': lot.montant_recompense,
                         'message': 'Procédez au paiement du pack'})

    @action(detail=False, methods=['get'])
    def propositions(self, request):
        """
        Packs possibles : mes pièces à payer (accès accordé, hors pack), trouvées
        par une même personne, dès PACK_MIN_DOCUMENTS pièces. N'expose pas qui
        les a trouvées : seulement les dossiers à regrouper et les montants.
        """
        from collections import defaultdict

        from django.conf import settings

        from transaction.models import Transaction

        groupes = defaultdict(list)
        dossiers = Transaction.objects.filter(
            perdant=request.user, active=True, statut_acces='accorde', statut__in=('en_attente', 'echoue'),
        ).select_related('lot')
        for dossier in dossiers:
            if dossier.lot_id and dossier.lot.statut != 'dissous':
                continue
            if services._paiement_en_cours(dossier):
                continue
            groupes[dossier.inventeur_id].append(dossier)
        propositions = [
            {
                'dossiers': [d.pk for d in groupe],
                'montant_pack': settings.PACK_PRIX,
                'montant_unitaire_total': sum(int(d.montant_recompense) for d in groupe),
            }
            for groupe in groupes.values()
            if len(groupe) >= settings.PACK_MIN_DOCUMENTS
        ]
        return Response(propositions)

    @action(detail=True, methods=['post'])
    def dissoudre(self, request, pk=None):
        """Défait le pack avant paiement : chaque pièce retrouve son tarif unitaire."""
        lot = self.get_object()
        if services.lot_paiement_en_cours(lot):
            return erreur("Un paiement est en cours pour ce pack : patientez sa confirmation.")
        try:
            pack.dissoudre_lot(lot)
        except pack.ErreurPack as exc:
            return erreur(str(exc))
        return Response(status=status.HTTP_204_NO_CONTENT)


class PortefeuilleView(APIView):
    """Solde de la personne qui a trouvé des pièces : disponible, à venir, retiré."""
    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(responses={200: PortefeuilleSerializer})
    def get(self, request):
        return Response(PortefeuilleSerializer(portefeuille.solde(request.user)).data)


class RetraitViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                     viewsets.GenericViewSet):
    """
    Demandes de retrait vers Mobile Money (Wave, Orange Money, MTN MoMo).
    Traitées à la main par l'administration en attendant l'API de versement.
    """
    serializer_class = RetraitSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Retrait.objects.none()
        return Retrait.objects.filter(inventeur=self.request.user)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data
        try:
            retrait = portefeuille.demander_retrait(
                request.user, donnees['montant'], donnees['operateur'], donnees['telephone'],
            )
        except portefeuille.ErreurRetrait as exc:
            return erreur(str(exc))
        return Response(self.get_serializer(retrait).data, status=status.HTTP_201_CREATED)
