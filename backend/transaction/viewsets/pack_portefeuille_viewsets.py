from drf_yasg.utils import no_body, swagger_auto_schema
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from base.exceptions import erreur
from base.throttles import LecturePubliqueThrottle
from transaction import pack, portefeuille, services
from transaction.paiement import ErreurPaiement, initier_paiement, moyen_choisi, nouvelle_reference
from transaction.models import Lot, Retrait
from transaction.serializers.pack_portefeuille_serializers import (
    CreationLotSerializer,
    LotSerializer,
    PortefeuilleSerializer,
    RetraitSerializer,
    TarifPackSerializer,
)


class LotViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    Pack multi-documents du propriétaire : au moins PACK_MIN_DOCUMENTS pièces (2)
    trouvées par la même personne, payées en une fois au prix du pack.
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
        """
        Lien de paiement du pack (un lien récent est réutilisé en cas de double clic).
        Corps : {"moyen": "wave"} (obligatoire avec Jèko).
        """
        lot = self.get_object()
        if lot.statut != 'en_attente':
            return erreur("Ce pack n'est plus payable.")
        try:
            moyen = moyen_choisi(request.data)
        except ErreurPaiement as exc:
            return erreur(str(exc))
        existant = services.lien_paiement_existant(lot, moyen)
        if existant is None:
            reference = nouvelle_reference('PCK')
            try:
                demande = initier_paiement(reference, lot.montant_recompense, moyen)
                lot = services.preparer_paiement_lot(lot, reference, demande, moyen)
            except ErreurPaiement as exc:
                return erreur(str(exc), status.HTTP_503_SERVICE_UNAVAILABLE)
            except services.ErreurMetier as exc:
                return erreur(str(exc))
            lien = lot.lien_paiement
        else:
            lien, reference = existant.lien_paiement, existant.reference
        return Response({'lien_paiement': lien, 'reference': reference, 'montant': lot.montant_recompense,
                         'message': 'Procédez au paiement du pack'})

    @swagger_auto_schema(responses={200: TarifPackSerializer})
    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny],
            throttle_classes=[LecturePubliqueThrottle])
    def tarif(self, request):
        """
        Grille publique du pack : nombre minimum de pièces et pack au plafond (prix
        maximum), avec les parts de l'inventeur, de la police et de KLATA (FCFA). Le
        prix de chaque pièce dans un pack est donné par les types de document (prix_pack).
        """
        from django.conf import settings

        return Response(TarifPackSerializer({'nombre_minimum': settings.PACK_MIN_DOCUMENTS,
                                             **pack.tarif_pack()}).data)

    @action(detail=False, methods=['get'])
    def propositions(self, request):
        """
        Packs possibles : mes pièces à payer (accès accordé, hors pack), trouvées
        par une même personne, dès PACK_MIN_DOCUMENTS pièces, quand le pack coûte
        moins cher que les tarifs unitaires. N'expose pas qui les a trouvées :
        seulement les dossiers à regrouper et les montants (FCFA entiers).
        montant_pack et montant_unitaire_total comprennent tous deux les
        pourboires déjà ajoutés (`pourboires`) ; `economie` les exclut.
        """
        from collections import defaultdict

        from django.conf import settings

        from transaction.models import Transaction

        groupes = defaultdict(list)
        dossiers = Transaction.objects.filter(
            perdant=request.user, active=True, statut_acces='accorde', statut__in=('en_attente', 'echoue'),
        ).select_related('lot', 'declaration_decouverte__type_document')
        for dossier in dossiers:
            if dossier.lot_id and dossier.lot.statut != 'dissous':
                continue
            if services._paiement_en_cours(dossier):
                continue
            groupes[dossier.inventeur_id].append(dossier)
        propositions = []
        for groupe in groupes.values():
            # Pas de pack s'il ne fait pas baisser le prix (comparé hors pourboire)
            if len(groupe) < settings.PACK_MIN_DOCUMENTS or not pack.pack_avantageux(groupe):
                continue
            # Les pourboires restent dus dans les deux cas : ils s'ajoutent aux deux montants
            pourboires = sum(int(d.pourboire) for d in groupe)
            unitaire = sum(pack.tarif_unitaire(d) for d in groupe)
            tarif = pack.parts_pack(pack.prix_pack(groupe))
            propositions.append({
                'dossiers': [d.pk for d in groupe],
                'montant_pack': tarif['montant_recompense'] + pourboires,
                'montant_unitaire_total': unitaire + pourboires,
                'pourboires': pourboires,
                'economie': unitaire - tarif['montant_recompense'],
                'tarif': tarif,
            })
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
    throttle_scope = None  # défini sur l'envoi du code (otp_burst)

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Retrait.objects.none()
        return Retrait.objects.filter(inventeur=self.request.user)

    def create(self, request, *args, **kwargs):
        """
        Demande de retrait. Vers un autre numéro que celui du compte, `code` (reçu
        par SMS après POST retraits/code/) est obligatoire : sinon 400 sur le champ `code`.
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data
        try:
            retrait = portefeuille.demander_retrait(
                request.user, donnees['montant'], donnees['operateur'], donnees['telephone'],
                code=donnees.get('code'),
            )
        except portefeuille.ErreurCodeRetrait as exc:
            raise ValidationError({'code': [str(exc)]})
        except portefeuille.ErreurRetrait as exc:
            return erreur(str(exc))
        return Response(self.get_serializer(retrait).data, status=status.HTTP_201_CREATED)

    @swagger_auto_schema(request_body=no_body, responses={200: 'Code envoyé'})
    @action(detail=False, methods=['post'], url_path='code', throttle_scope='otp_burst')
    def code(self, request):
        """
        Envoie un code à 6 chiffres au téléphone du compte : il autorise un
        retrait vers un autre numéro (champ `code` de la demande de retrait).
        """
        from base.sms import ErreurEnvoiSMS
        from compte.otp import ErreurOTP

        try:
            portefeuille.envoyer_code_retrait(request.user)
        except ErreurOTP as exc:
            return erreur(str(exc), exc.statut_http)
        except ErreurEnvoiSMS:
            return erreur("Le SMS n'a pas pu être envoyé. Réessayez plus tard.", status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({'detail': "Un code a été envoyé par SMS au numéro de votre compte."})
