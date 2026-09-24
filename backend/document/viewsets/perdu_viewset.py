from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from base.utils import normaliser_nom, normaliser_numero
from document.matching import calculer_score
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from document.serializers.perdu_serializer import DeclarationPerteSerializer
from document.serializers.trouver_serializer import RechercheSerializer
from document.viewsets.mixins import DeclarationMixin


class DeclarationPerteViewSet(DeclarationMixin, viewsets.ModelViewSet):
    """
    Viewset pour les déclarations de perte.
    La recherche est publique ; le reste nécessite une connexion.
    """
    serializer_class = DeclarationPerteSerializer
    permission_classes = [permissions.IsAuthenticated]
    statut_modifiable = 'en_recherche'
    throttle_scope = None  # défini sur l'action publique 'rechercher'

    def get_queryset(self):
        """
        Chaque perdant voit seulement ses propres déclarations.
        """
        if getattr(self, 'swagger_fake_view', False):
            return DeclarationPerte.objects.none()
        return DeclarationPerte.objects.filter(
            perdant=self.request.user,
            active=True
        ).select_related('type_document')

    def perform_create(self, serializer):
        """
        Assigne automatiquement le perdant connecté.
        """
        serializer.save(perdant=self.request.user)

    @swagger_auto_schema(request_body=RechercheSerializer)
    @action(detail=False, methods=['post'],
            permission_classes=[permissions.AllowAny],
            authentication_classes=[],
            throttle_scope='recherche')
    def rechercher(self, request):
        """
        Recherche publique : indique seulement si un document correspondant
        a été trouvé. Aucun détail n'est renvoyé sans connexion.
        """
        serializer = RechercheSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        type_document = serializer.validated_data['type_document']
        numero = normaliser_numero(serializer.validated_data.get('numero_document'))
        nom = normaliser_nom(serializer.validated_data.get('nom_proprietaire'))

        candidats = DeclarationDecouverte.objects.filter(
            type_document=type_document,
            statut='en_attente',
            active=True,
        )
        if numero:
            candidats = candidats.filter(numero_normalise=numero)
        else:
            candidats = candidats.filter(nom_normalise=nom)

        trouve = any(
            calculer_score(numero, nom, c.numero_normalise, c.nom_normalise)
            for c in candidats.only('numero_normalise', 'nom_normalise')[:20]
        )
        if trouve:
            return Response({
                'correspondance': True,
                'message': 'Un document correspondant a été trouvé. '
                           'Inscrivez-vous et déclarez votre perte pour le récupérer.',
            }, status=status.HTTP_200_OK)

        return Response({
            'correspondance': False,
            'message': 'Aucune correspondance trouvée. Déclarez votre perte pour être alerté.'
        }, status=status.HTTP_200_OK)

