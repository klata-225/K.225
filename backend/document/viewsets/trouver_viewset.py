from rest_framework import viewsets, permissions
from backend.document.models.trouver import DeclarationDecouverte
from backend.document.serializers.trouver_serializer import DeclarationDecouverteSerializer


class DeclarationDecouverteViewSet(viewsets.ModelViewSet):
    """
    Viewset pour les déclarations de découverte.
    L'inventeur doit être connecté pour tout accès.
    """
    serializer_class = DeclarationDecouverteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        """
        Chaque inventeur voit SEULEMENT ses propres déclarations.
        """
        return DeclarationDecouverte.objects.filter(
            inventeur=self.request.user,
            active=True
        )

    def perform_create(self, serializer):
        """
        Assigne automatiquement l'inventeur connecté
        au moment de la création.
        """
        serializer.save(inventeur=self.request.user)