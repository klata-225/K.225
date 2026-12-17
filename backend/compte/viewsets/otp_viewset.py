from django.conf import settings
from django.db import transaction
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from base.sms import ErreurEnvoiSMS, envoyer_sms
from base.utils import normaliser_telephone
from compte.models.compte import Compte
from compte.otp import ErreurOTP, demander_code, verifier_code
from compte.serializers.otp_serializer import (
    EnvoiOTPSerializer,
    VerificationOTPSerializer
)
from document.rattachement import rattacher_declarations

MESSAGE_ECHEC_VERIFICATION = 'Code OTP invalide ou expiré.'
MESSAGE_COMPTE_INCONNU = "Ce numéro n'a pas de compte. Inscrivez-vous."
MESSAGE_COMPTE_EXISTANT = 'Ce numéro a déjà un compte. Connectez-vous.'
MESSAGE_DEMO_REFUSE = "KLATA est en démonstration privée : ce numéro n'est pas autorisé pour le moment."


def numeros_demo():
    """Numéros autorisés en démonstration privée (DEMO_NUMEROS), normalisés ; vide hors démonstration."""
    numeros = {normaliser_telephone(numero) for numero in settings.DEMO_NUMEROS}
    # « 0700000101 » vaut « +2250700000101 »
    return {f'+225{n}' if n.isdigit() and len(n) == 10 else n for n in numeros}


class OTPViewSet(viewsets.ViewSet):
    """
    Connexion par SMS. Le compte n'est créé qu'à la vérification du code, et
    seulement sur le parcours d'inscription : aucun SMS pour un parcours impossible.
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'otp_burst'

    @swagger_auto_schema(request_body=EnvoiOTPSerializer)
    @action(detail=False, methods=['post'])
    def envoyer(self, request):
        """
        Reçoit telephone et parcours, et envoie un code par SMS.
        """
        serializer = EnvoiOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        telephone = serializer.validated_data['telephone']
        message = {'message': f'Code OTP envoyé au {telephone}'}

        # Démonstration privée : aucun code pour un numéro hors de la liste
        demo = numeros_demo()
        if demo and telephone not in demo:
            return Response({'erreur': MESSAGE_DEMO_REFUSE}, status=status.HTTP_403_FORBIDDEN)

        # Compte désactivé : même réponse, pour ne pas révéler l'état du compte.
        if Compte.objects.filter(telephone=telephone, is_active=False).exists():
            return Response(message, status=status.HTTP_200_OK)

        existe = Compte.objects.filter(telephone=telephone).exists()
        parcours = serializer.validated_data['parcours']
        if parcours == 'connexion' and not existe:
            return Response({'erreur': MESSAGE_COMPTE_INCONNU}, status=status.HTTP_404_NOT_FOUND)
        if parcours == 'inscription' and existe:
            return Response({'erreur': MESSAGE_COMPTE_EXISTANT}, status=status.HTTP_409_CONFLICT)

        try:
            otp = demander_code(telephone)
        except ErreurOTP as exc:
            return Response({'erreur': str(exc)}, status=exc.statut_http)

        try:
            envoyer_sms(telephone, f"Votre code KLATA : {otp}. Il expire dans {settings.OTP_VALIDITE_MINUTES} minutes.")
        except ErreurEnvoiSMS:
            return Response(
                {'erreur': "Le SMS n'a pas pu être envoyé. Réessayez plus tard."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        # Développement uniquement : EXPOSE_OTP est forcé à False si DEBUG est désactivé.
        # Démonstration privée : le code est affiché, faute de fournisseur SMS (numéro autorisé, vu plus haut).
        if settings.EXPOSE_OTP or demo:
            message['otp'] = otp
        return Response(message, status=status.HTTP_200_OK)

    @swagger_auto_schema(request_body=VerificationOTPSerializer)
    @action(detail=False, methods=['post'])
    def verifier(self, request):
        """
        Reçoit telephone + otp_code + parcours. Crée le compte à l'inscription,
        rattache les déclarations faites sans compte et renvoie les jetons JWT.
        """
        serializer = VerificationOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        telephone = serializer.validated_data['telephone']
        with transaction.atomic():
            if Compte.objects.filter(telephone=telephone, is_active=False).exists():
                return Response({'erreur': MESSAGE_ECHEC_VERIFICATION}, status=status.HTTP_400_BAD_REQUEST)
            if (serializer.validated_data['parcours'] == 'connexion'
                    and not Compte.objects.filter(telephone=telephone).exists()):
                return Response({'erreur': MESSAGE_COMPTE_INCONNU}, status=status.HTTP_404_NOT_FOUND)
            code = verifier_code(telephone, serializer.validated_data['otp_code'])
            if code is None:
                return Response({'erreur': MESSAGE_ECHEC_VERIFICATION}, status=status.HTTP_400_BAD_REQUEST)

            compte, _ = Compte.objects.get_or_create(
                telephone=telephone,
                defaults={'username': telephone},
            )
            if not compte.is_verified:
                compte.is_verified = True
                compte.save(update_fields=['is_verified'])
            rattachees = rattacher_declarations(compte)

        refresh = RefreshToken.for_user(compte)
        return Response({
            'message': 'Connexion réussie',
            'declarations_rattachees': rattachees,
            'access': str(refresh.access_token),
            'refresh': str(refresh),
        }, status=status.HTTP_200_OK)
