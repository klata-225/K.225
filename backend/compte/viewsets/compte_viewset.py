from drf_yasg.utils import swagger_auto_schema
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from compte.serializers.compte_serializer import CompteSerializer


class ProfilView(generics.RetrieveUpdateAPIView):
    """
    Profil de l'utilisateur connecté : lecture (GET) et mise à jour (PATCH/PUT).
    Pas de création ni de suppression par l'API.
    """
    serializer_class = CompteSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_object(self):
        return self.request.user


class DeconnexionView(APIView):
    """
    Invalide le jeton de rafraîchissement (liste noire).
    """
    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(request_body=None)
    def post(self, request):
        jeton = request.data.get('refresh')
        if not jeton:
            return Response({'erreur': 'Le jeton refresh est requis.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            RefreshToken(jeton).blacklist()
        except TokenError:
            return Response({'erreur': 'Jeton invalide ou déjà révoqué.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'Déconnexion réussie'}, status=status.HTTP_200_OK)
