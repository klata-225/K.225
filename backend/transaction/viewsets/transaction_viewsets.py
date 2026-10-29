from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from base.exceptions import erreur
from localisation.models import JourFerie

from transaction import services
from transaction.paiement import ErreurPaiement, initier_paiement, moyen_choisi, nouvelle_reference
from transaction.models.transaction import Transaction
from transaction.serializers.transaction_serializer import (
    PlanificationDepotSerializer,
    ReclamationSerializer,
    TransactionSerializer,
)



class TransactionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Dossiers de restitution, du point de vue des deux parties :
    1. le propriétaire réclame une pièce trouvée (reclamer) ;
    2. la personne qui l'a trouvée accorde ou refuse l'accès ;
    3. le propriétaire paie la récompense en séquestre (initier_sequestre) ;
    4. dépôt au commissariat, puis restitution au guichet (app commissariat),
       qui libère automatiquement la récompense.
    Lecture seule : les changements passent par ces actions.
    """
    serializer_class = TransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Transaction.objects.none()
        queryset = Transaction.objects.filter(active=True).select_related(
            'declaration_perte__type_document', 'declaration_decouverte__type_document',
            'rdv_commissariat__commune', 'depot__commissariat__commune', 'lot',
        ).prefetch_related('temoignages')
        # Le staff garde l'accès à tout dossier (remboursement, litige), mais sa
        # liste reste celle de son espace personnel, sauf demande explicite (?tous=1)
        tous = self.action != 'list' or self.request.query_params.get('tous') in ('1', 'true', 'oui')
        if self.request.user.is_staff and tous:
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
        Corps : {"moyen": "wave", "pourboire": 0} (moyen obligatoire avec Jèko).
        """
        sequestre = self.get_object()
        if sequestre.perdant_id != request.user.pk:
            raise PermissionDenied("Seul le propriétaire du document peut payer la récompense.")
        if sequestre.statut not in ('en_attente', 'echoue'):
            return erreur('Transaction déjà traitée')

        try:
            moyen = moyen_choisi(request.data)
        except ErreurPaiement as exc:
            return erreur(str(exc))

        # Double clic ou retour sur la page : le lien récent est réutilisé (pourboire inchangé)
        existant = services.lien_paiement_existant(sequestre, moyen)
        if existant is None and 'pourboire' in request.data:
            try:
                sequestre = services.appliquer_pourboire(sequestre, request.data.get('pourboire') or 0)
            except (services.ErreurMetier, ArithmeticError, ValueError, TypeError) as exc:
                message = str(exc) if isinstance(exc, services.ErreurMetier) else "Pourboire invalide."
                return erreur(message)
        if existant is not None and sequestre.statut == 'en_attente':
            return Response({
                'lien_paiement': existant.lien_paiement,
                'reference': existant.reference,
                'montant': sequestre.montant_recompense,
                'message': 'Procédez au paiement de la récompense'
            }, status=status.HTTP_200_OK)

        reference = nouvelle_reference('SEQ')
        try:
            demande = initier_paiement(reference, sequestre.montant_recompense, moyen)
            sequestre = services.preparer_paiement_sequestre(sequestre, reference, demande, moyen)
        except ErreurPaiement as exc:
            return erreur(str(exc), status.HTTP_503_SERVICE_UNAVAILABLE)
        except services.ErreurMetier as exc:
            return erreur(str(exc))

        return Response({
            'lien_paiement': sequestre.lien_paiement,
            'reference': sequestre.reference_genius,
            'montant': sequestre.montant_recompense,
            'message': 'Procédez au paiement de la récompense'
        }, status=status.HTTP_200_OK)

    @swagger_auto_schema(request_body=PlanificationDepotSerializer)
    @action(detail=True, methods=['post'])
    def planifier_depot(self, request, pk=None):
        """
        La personne qui a trouvé la pièce choisit le commissariat, le jour et
        l'heure du dépôt, avant la date limite.
        """
        dossier = self.get_object()
        serializer = PlanificationDepotSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data
        try:
            dossier = services.planifier_depot(
                dossier.pk, request.user, donnees['commissariat'], donnees['date'], donnees['heure'],
            )
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response(self.get_serializer(dossier).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'])
    def creneaux(self, request):
        """
        Créneaux de dépôt proposés (le week-end, seulement dans les postes ouverts),
        et jours fériés des 60 prochains jours, à retirer du calendrier.
        """
        aujourd_hui = timezone.localdate()
        feries = JourFerie.objects.filter(
            date__range=(aujourd_hui, aujourd_hui + timedelta(days=60)),
        ).values_list('date', flat=True)
        return Response({
            'semaine': services.CRENEAUX,
            'week_end': services.CRENEAUX_WEEKEND,
            'jours_feries': [jour.isoformat() for jour in feries],
        })

    @action(detail=True, methods=['post'],
            permission_classes=[permissions.IsAdminUser])
    def rembourser(self, request, pk=None):
        """
        L'administration rembourse le perdant (pièce jamais déposée, litige).
        Si la pièce est déjà déposée, `forcer=true` est exigé (dépôt frauduleux) :
        le dépôt passe alors en litige.
        """
        sequestre = self.get_object()
        forcer = str(request.data.get('forcer', '')).lower() in ('1', 'true', 'oui')
        try:
            sequestre = services.rembourser(sequestre.pk, motif=request.data.get('motif') or None, forcer=forcer)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({
            'message': 'Récompense remboursée au perdant',
            'montant_recompense': sequestre.montant_recompense,
        }, status=status.HTTP_200_OK)
