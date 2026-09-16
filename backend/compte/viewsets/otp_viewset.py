from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from drf_yasg.utils import swagger_auto_schema
from drf_yasg import openapi
from rest_framework.throttling import ScopedRateThrottle
from backend.compte.models.compte import Compte
import os
from django.conf import settings
from rest_framework_simplejwt.tokens import RefreshToken
from backend.compte.models.compte import Compte
from backend.compte.serializers.otp_serializer import (
    EnvoiOTPSerializer,
    VerificationOTPSerializer
)


class OTPViewSet(viewsets.ViewSet):
    """
    Gère l'envoi et la vérification de l'OTP.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp_burst'
    
    @action(detail=False, methods=['post'])
    def envoyer(self, request):
        """
        Reçoit telephone + type_compte
        Génère et envoie l'OTP par SMS.
        """
        serializer = EnvoiOTPSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        telephone = serializer.validated_data['telephone']
        type_compte = serializer.validated_data['type_compte']

        # Récupère ou crée le compte
        compte, created = Compte.objects.get_or_create(
            telephone=telephone,
            defaults={
                'username': telephone,
                'type_compte': type_compte,
            }
        )

        # Génère l'OTP
        otp = compte.generer_otp()

        # TODO: Envoyer le SMS via Africa's Talking
        # africastalking.send_sms(telephone, f"Votre code KLATA : {otp}")

        # En développement → on retourne le code directement sous condition de DEBUG/EXPOSE_OTP

        
        response_data = {
            'message': f'Code OTP envoyé au {telephone}',
        }
        
        if settings.DEBUG or os.environ.get('EXPOSE_OTP', 'False').lower() in ('true', '1'):
            response_data['otp'] = otp

        return Response(response_data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def verifier(self, request):
        """
        Reçoit telephone + otp_code.
        Vérifie le code et retourne le token JWT.
        """
        serializer = VerificationOTPSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        telephone = serializer.validated_data['telephone']
        otp_code = serializer.validated_data['otp_code']

        # Cherche le compte
        try:
            compte = Compte.objects.get(telephone=telephone)
        except Compte.DoesNotExist:
            return Response(
                {'erreur': 'Compte introuvable'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Vérifie l'OTP
        if not compte.otp_est_valide(otp_code):
            return Response(
                {'erreur': 'Code OTP invalide ou expiré'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # OTP valide → compte vérifié
        compte.is_verified = True
        compte.otp_code = None      # efface le code utilisé
        compte.otp_expires = None   # efface l'expiration
        compte.save()

        # Génère le token JWT
        refresh = RefreshToken.for_user(compte)

        return Response({
            'message': 'Connexion réussie',
            'type_compte': compte.type_compte,
            'access': str(refresh.access_token),
            'refresh': str(refresh),
        }, status=status.HTTP_200_OK)
    
