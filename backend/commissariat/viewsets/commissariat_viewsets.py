import logging

from django.utils import timezone
from drf_yasg.utils import swagger_auto_schema
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from base.exceptions import erreur
from base.throttles import LecturePubliqueThrottle
from base.utils import distance_km
from commissariat import connexion, services
from commissariat.journal import journaliser
from commissariat.models import Alerte, Commissariat, Depot, Inventaire
from commissariat.permissions import EstAgent, EstAgentConnecte, agent_de
from commissariat.serializers import (
    AgentSerializer,
    AlerteSerializer,
    ChangementMotDePasseSerializer,
    CommissariatSerializer,
    ConnexionAgentSerializer,
    DepotCreationSerializer,
    DepotSerializer,
    DossierGuichetSerializer,
    InventaireSerializer,
    NonConformiteSerializer,
    ReclamationGuichetSerializer,
    SignatureDechargeSerializer,
    ValidationRestitutionSerializer,
)

logger = logging.getLogger('klata.guichet')


class CommissariatViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Postes de police (liste publique), pour choisir où déposer une pièce.
    Filtres : ?ville=<id|slug>, ?commune=<id|nom>, ?ouverts=1.
    ?proche=<latitude>,<longitude> trie par distance et renvoie distance_km.
    """
    serializer_class = CommissariatSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LecturePubliqueThrottle]
    pagination_class = None

    def get_queryset(self):
        queryset = Commissariat.objects.filter(
            active=True, ville__active=True, ville__service_disponible=True,
        ).select_related('ville', 'commune')
        if getattr(self, 'swagger_fake_view', False) or self.request is None:
            return queryset
        params = self.request.query_params
        ville = params.get('ville')
        if ville:
            queryset = queryset.filter(**({'ville_id': ville} if ville.isdigit() else {'ville__slug': ville}))
        commune = params.get('commune')
        if commune:
            queryset = queryset.filter(
                **({'commune_id': commune} if commune.isdigit() else {'commune__nom__iexact': commune})
            )
        if params.get('ouverts') in ('1', 'true', 'oui'):
            queryset = queryset.filter(ouvert=True)
        return queryset

    def list(self, request, *args, **kwargs):
        postes = list(self.get_queryset())
        proche = request.query_params.get('proche')
        if proche:
            try:
                latitude, longitude = (float(v) for v in proche.split(','))
            except ValueError:
                return erreur("Paramètre proche attendu : latitude,longitude.")
            for poste in postes:
                poste.distance_km = distance_km(latitude, longitude, poste.latitude, poste.longitude)
            postes.sort(key=lambda p: (p.distance_km is None, p.distance_km or 0))
        return Response(self.get_serializer(postes, many=True).data)


class ConnexionAgentView(APIView):
    """Connexion au guichet avec le matricule et le mot de passe donnés par KLATA."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'connexion_agent'

    @swagger_auto_schema(request_body=ConnexionAgentSerializer)
    def post(self, request):
        serializer = ConnexionAgentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            agent = connexion.connecter(
                serializer.validated_data['matricule'], serializer.validated_data['mot_de_passe'],
            )
        except connexion.ErreurConnexion as exc:
            return erreur(str(exc), exc.statut_http)
        return Response({**connexion.jetons(agent), 'agent': AgentSerializer(agent).data})


class ChangementMotDePasseView(APIView):
    """L'agent remplace son mot de passe (obligatoire avant d'ouvrir le guichet s'il est provisoire)."""
    permission_classes = [EstAgentConnecte]
    throttle_scope = 'connexion_agent'

    @swagger_auto_schema(request_body=ChangementMotDePasseSerializer)
    def post(self, request):
        serializer = ChangementMotDePasseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        agent = agent_de(request.user)
        try:
            connexion.changer_mot_de_passe(
                agent, serializer.validated_data['actuel'], serializer.validated_data['nouveau'],
            )
        except connexion.ErreurConnexion as exc:
            return erreur(str(exc), exc.statut_http)
        return Response(AgentSerializer(agent).data)


class AgentConnecteView(APIView):
    """Profil de l'agent connecté et son poste (indique si le mot de passe est encore provisoire)."""
    permission_classes = [EstAgentConnecte]

    def get(self, request):
        return Response(AgentSerializer(agent_de(request.user)).data)


class DossierGuichetView(APIView):
    """L'agent saisit un code DEP ou RET : informations pour vérifier la pièce et la personne."""
    permission_classes = [EstAgent]

    def get(self, request, code):
        try:
            dossier = services.trouver_dossier(code, agent_de(request.user))
        except services.GuichetBloque as exc:
            return erreur(str(exc), status.HTTP_429_TOO_MANY_REQUESTS)
        if dossier is None:
            return erreur("Aucun dossier ne correspond à ce code.", status.HTTP_404_NOT_FOUND)
        pour_restitution = services.normaliser_code(code).startswith('RET-')
        return Response(DossierGuichetSerializer(
            dossier, context={'pour_restitution': pour_restitution, 'request': request},
        ).data)


class DepotViewSet(mixins.CreateModelMixin,
                   mixins.ListModelMixin,
                   mixins.RetrieveModelMixin,
                   viewsets.GenericViewSet):
    """
    Registre du poste de l'agent connecté (filtre ?statut=en_garde|restituee),
    et enregistrement d'un dépôt.
    """
    serializer_class = DepotSerializer
    permission_classes = [EstAgent]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Depot.objects.none()
        agent = agent_de(self.request.user)
        queryset = Depot.objects.filter(commissariat=agent.commissariat).select_related(
            'dossier__declaration_perte', 'dossier__declaration_decouverte__type_document',
            'dossier__inventeur', 'agent_depot', 'agent_restitution', 'commissariat__commune',
        )
        statut = self.request.query_params.get('statut')
        return queryset.filter(statut=statut) if statut else queryset

    @swagger_auto_schema(request_body=DepotCreationSerializer, responses={201: DepotSerializer})
    def create(self, request, *args, **kwargs):
        serializer = DepotCreationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data
        try:
            depot = services.deposer(
                agent_de(request.user), donnees['code_dossier'], donnees['etat'], donnees['numero_piece_deposant'],
                photo=donnees.get('photo'),
            )
        except services.GuichetBloque as exc:
            return erreur(str(exc), status.HTTP_429_TOO_MANY_REQUESTS)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response(DepotSerializer(depot, context={'request': request}).data, status=status.HTTP_201_CREATED)


class ReclamationViewSet(viewsets.ViewSet):
    """
    Restitution au guichet. L'identifiant d'une réclamation est celui de la
    ligne du registre (dépôt).
    """
    permission_classes = [EstAgent]

    @swagger_auto_schema(request_body=ReclamationGuichetSerializer)
    def create(self, request):
        serializer = ReclamationGuichetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            depot = services.ouvrir_restitution(agent_de(request.user), serializer.validated_data['code_retrait'])
        except services.GuichetBloque as exc:
            return erreur(str(exc), status.HTTP_429_TOO_MANY_REQUESTS)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({
            'id': depot.pk,
            'statut': depot.statut,
            'commissariat': {'nom': depot.commissariat.libelle, 'adresse': depot.commissariat.adresse},
            'dossier': DossierGuichetSerializer(
                depot.dossier, context={'pour_restitution': True, 'request': request},
            ).data,
        }, status=status.HTTP_201_CREATED)

    @swagger_auto_schema(request_body=ValidationRestitutionSerializer)
    @action(detail=True, methods=['post'])
    def valider(self, request, pk=None):
        """Identité vérifiée : génère le QR code de décharge que le propriétaire va scanner."""
        serializer = ValidationRestitutionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            depot = services.valider_restitution(
                agent_de(request.user), pk, serializer.validated_data['numero_piece_proprietaire'],
            )
        except services.GuichetBloque as exc:
            return erreur(str(exc), status.HTTP_429_TOO_MANY_REQUESTS)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({
            'qr_code_token': depot.jeton_decharge,
            'expire_le': depot.jeton_expire_le,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'])
    def statut(self, request, pk=None):
        """Permet au guichet de savoir si le propriétaire a signé la décharge."""
        depot = Depot.objects.filter(pk=pk, commissariat=agent_de(request.user).commissariat).first()
        if depot is None:
            return erreur("Réclamation introuvable.", status.HTTP_404_NOT_FOUND)
        return Response({
            'statut': depot.statut,
            'decharge_signee': depot.decharge_signee_le is not None,
            'decharge_signee_le': depot.decharge_signee_le,
        })

    @swagger_auto_schema(request_body=NonConformiteSerializer)
    @action(detail=True, methods=['post'], url_path='non-conforme')
    def non_conforme(self, request, pk=None):
        """La pièce ne correspond pas au dossier : dossier annulé, propriétaire remboursé, pièce gardée."""
        serializer = NonConformiteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            depot = services.declarer_non_conforme(
                agent_de(request.user), pk, serializer.validated_data.get('remarque', ''),
            )
        except services.GuichetBloque as exc:
            return erreur(str(exc), status.HTTP_429_TOO_MANY_REQUESTS)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({'statut': depot.statut}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='confirmer-scan')
    def confirmer_scan(self, request, pk=None):
        """Décharge signée : la pièce est remise et la récompense libérée."""
        try:
            depot = services.confirmer_restitution(agent_de(request.user), pk)
        except services.GuichetBloque as exc:
            return erreur(str(exc), status.HTTP_429_TOO_MANY_REQUESTS)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({'date_restitution': depot.date_restitution}, status=status.HTTP_200_OK)


class SignatureDechargeView(APIView):
    """Le propriétaire, connecté sur son téléphone, signe la décharge en scannant le QR."""
    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(request_body=SignatureDechargeSerializer)
    def post(self, request):
        serializer = SignatureDechargeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            depot = services.signer_decharge(request.user, serializer.validated_data['jeton'])
        except services.GuichetBloque as exc:
            return erreur(str(exc), status.HTTP_429_TOO_MANY_REQUESTS)
        except services.ErreurMetier as exc:
            return erreur(str(exc))
        return Response({
            'message': "Décharge signée. L'agent va vous remettre votre pièce.",
            'commissariat': depot.commissariat.libelle,
            'decharge_signee_le': depot.decharge_signee_le,
        }, status=status.HTTP_200_OK)


class AlerteViewSet(mixins.CreateModelMixin,
                    mixins.ListModelMixin,
                    mixins.RetrieveModelMixin,
                    mixins.UpdateModelMixin,
                    viewsets.GenericViewSet):
    """Alertes urgentes partagées entre les postes. Pas de suppression."""
    serializer_class = AlerteSerializer
    permission_classes = [EstAgent]
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def get_queryset(self):
        return Alerte.objects.filter(active=True).select_related('agent__commissariat')

    def _verifier_poste(self, alerte):
        if alerte.agent.commissariat_id != agent_de(self.request.user).commissariat_id:
            raise PermissionDenied("Seul le poste qui a créé cette alerte peut la modifier.")

    def perform_update(self, serializer):
        self._verifier_poste(serializer.instance)
        serializer.save()

    def perform_create(self, serializer):
        serializer.save(
            agent=agent_de(self.request.user),
            date_perte=serializer.validated_data.get('date_perte') or timezone.localdate(),
        )

    @action(detail=True, methods=['post'])
    def localiser(self, request, pk=None):
        alerte = self.get_object()
        self._verifier_poste(alerte)
        alerte.statut = 'localise'
        alerte.save(update_fields=['statut', 'updated_at'])
        return Response(self.get_serializer(alerte).data)


class InventaireView(APIView):
    """
    GET : derniers inventaires du poste. POST : l'agent coche les pièces présentes
    au coffre ; les pièces « en garde » au registre mais absentes sont signalées.
    """
    permission_classes = [EstAgent]

    def get(self, request):
        agent = agent_de(request.user)
        return Response([
            {'id': i.pk, 'date': i.created_at, 'agent': i.agent.nom, 'pieces_attendues': i.pieces_attendues,
             'manquants': i.manquants, 'conforme': i.conforme}
            for i in Inventaire.objects.filter(commissariat=agent.commissariat).select_related('agent')[:12]
        ])

    @swagger_auto_schema(request_body=InventaireSerializer)
    def post(self, request):
        serializer = InventaireSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        agent = agent_de(request.user)
        en_garde = set(Depot.objects.filter(commissariat=agent.commissariat, statut='en_garde').values_list('pk', flat=True))
        manquants = sorted(en_garde - set(serializer.validated_data['presents']))
        inventaire = Inventaire.objects.create(
            commissariat=agent.commissariat, agent=agent, pieces_attendues=len(en_garde), manquants=manquants,
            commentaire=serializer.validated_data.get('commentaire', ''),
        )
        journaliser('inventaire', agent=agent, pieces_attendues=len(en_garde), manquants=manquants)
        if manquants:
            logger.error("Inventaire %s du poste %s : %s pièce(s) manquante(s) : %s",
                         inventaire.pk, agent.commissariat.code, len(manquants), manquants)
        return Response({'id': inventaire.pk, 'pieces_attendues': len(en_garde), 'manquants': manquants,
                         'conforme': not manquants}, status=status.HTTP_201_CREATED)

