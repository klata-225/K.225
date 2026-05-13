from rest_framework import viewsets, permissions
from compte.models.compte import Compte
from compte.serializers.compte_serializer import CompteSerializer


class CompteViewSet(viewsets.ModelViewSet):
    """
    Gère le profil de l'utilisateur connecté.
    """
    serializer_class = CompteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Chaque utilisateur voit seulement son propre profil
        return Compte.objects.filter(id=self.request.user.id)