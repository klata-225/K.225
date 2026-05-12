from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from document.serializers.perdu_serializer import DeclarationPerteSerializer


class DeclarationPerteViewSet(viewsets.ModelViewSet):
    """
    Viewset pour les déclarations de perte.
    La recherche est publique.
    Les détails nécessitent une connexion.
    """
    serializer_class = DeclarationPerteSerializer

    def get_permissions(self):
        """
        Permissions différentes selon l'action.
        """
        if self.action == 'rechercher':
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        """
        Chaque perdant voit seulement ses propres déclarations.
        """
        return DeclarationPerte.objects.filter(
            perdant=self.request.user,
            active=True
        )

    def perform_create(self, serializer):
        """
        Assigne automatiquement le perdant connecté.
        """
        serializer.save(perdant=self.request.user)

    @action(detail=False, methods=['post'],
            permission_classes=[permissions.AllowAny])
    def rechercher(self, request):
        """
        Recherche publique — retourne juste oui ou non.
        Pas de détails sans connexion.
        """
        type_document = request.data.get('type_document')
        nom_proprietaire = request.data.get('nom_proprietaire')

        # Cherche une correspondance dans les déclarations de découverte
        correspondances = DeclarationDecouverte.objects.filter(
            type_document=type_document,
            statut='en_attente',
            active=True
        )

        if correspondances.exists():
            return Response({
                'correspondance': True,
                'message': 'Des documents correspondants ont été trouvés. '
                           'Inscrivez-vous pour voir les détails.',
                'nombre': correspondances.count()
            }, status=status.HTTP_200_OK)

        return Response({
            'correspondance': False,
            'message': 'Aucune correspondance trouvée. Revenez plus tard.'
        }, status=status.HTTP_200_OK)