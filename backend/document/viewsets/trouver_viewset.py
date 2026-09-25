from rest_framework import permissions, viewsets

from document.models.trouver import DeclarationDecouverte
from document.serializers.trouver_serializer import DeclarationDecouverteSerializer
from document.viewsets.mixins import DeclarationMixin


class DeclarationDecouverteViewSet(DeclarationMixin, viewsets.ModelViewSet):
    """
    Viewset pour les déclarations de découverte.
    L'inventeur doit être connecté pour tout accès.
    """
    serializer_class = DeclarationDecouverteSerializer
    permission_classes = [permissions.IsAuthenticated]
    statut_modifiable = 'en_attente'
    champ_dossier = 'declaration_decouverte'

    def get_queryset(self):
        """
        Chaque inventeur voit SEULEMENT ses propres déclarations.
        """
        if getattr(self, 'swagger_fake_view', False):
            return DeclarationDecouverte.objects.none()
        return DeclarationDecouverte.objects.filter(
            inventeur=self.request.user,
            active=True
        ).select_related('type_document')

    def perform_create(self, serializer):
        """
        Assigne automatiquement l'inventeur connecté.
        """
        serializer.save(inventeur=self.request.user)
