import ipaddress

from django.conf import settings
from drf_yasg.utils import swagger_auto_schema
from rest_framework import generics, permissions, serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from base.exceptions import erreur
from compte.models import Consentement
from compte.serializers.compte_serializer import CompteSerializer
from compte.suppression import ErreurSuppression, supprimer_compte


class ProfilView(generics.RetrieveUpdateDestroyAPIView):
    """
    Profil de l'utilisateur connecté : lecture (GET), mise à jour (PATCH/PUT)
    et suppression du compte à sa demande (DELETE, voir compte/suppression.py).
    """
    serializer_class = CompteSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_object(self):
        return self.request.user

    @swagger_auto_schema(responses={204: 'Compte supprimé (anonymisé)', 400: 'Argent ou dossier en jeu'})
    def delete(self, request, *args, **kwargs):
        """
        Supprime le compte : refusé (400) tant qu'un dossier est en cours, qu'un
        retrait attend ou que le solde n'est pas nul. L'historique financier est
        gardé, rattaché au compte anonymisé.
        """
        try:
            supprimer_compte(request.user)
        except ErreurSuppression as exc:
            return erreur(str(exc))
        return Response(status=status.HTTP_204_NO_CONTENT)


def adresse_ip_tronquee(request):
    """Adresse du client (en tenant compte de NUM_PROXIES), réduite à son réseau : /24 en IPv4, /48 en IPv6."""
    brute = BaseThrottle().get_ident(request)
    try:
        adresse = ipaddress.ip_address(brute.strip())
    except ValueError:
        return ''
    prefixe = 24 if adresse.version == 4 else 48
    return str(ipaddress.ip_network(f'{adresse}/{prefixe}', strict=False).network_address)


class ConsentementSerializer(serializers.Serializer):
    version = serializers.CharField(max_length=20)

    def validate_version(self, valeur):
        if valeur.strip() != settings.CGU_VERSION:
            raise serializers.ValidationError(
                f"Ces conditions ne sont plus en vigueur : acceptez la version {settings.CGU_VERSION}."
            )
        return valeur.strip()


class ConsentementView(APIView):
    """
    Enregistre l'accord de l'utilisateur connecté aux conditions d'utilisation
    en vigueur (CGU_VERSION) : version, date et adresse IP tronquée.
    """
    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(request_body=ConsentementSerializer)
    def post(self, request):
        serializer = ConsentementSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        consentement = Consentement.objects.create(
            compte=request.user,
            version=serializer.validated_data['version'],
            adresse_ip=adresse_ip_tronquee(request),
        )
        return Response({
            'version': consentement.version,
            'accepte_le': serializers.DateTimeField().to_representation(consentement.accepte_le),
        }, status=status.HTTP_201_CREATED)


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
            refresh = RefreshToken(jeton)
            # Seul le titulaire révoque son jeton : même réponse qu'un jeton invalide
            if str(refresh.get('user_id')) != str(request.user.pk):
                raise TokenError('autre titulaire')
            refresh.blacklist()
        except TokenError:
            return Response({'erreur': 'Jeton invalide ou déjà révoqué.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'Déconnexion réussie'}, status=status.HTTP_200_OK)
