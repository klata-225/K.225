from django.conf import settings
from django.db import transaction
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from base.sms import ErreurEnvoiSMS, envoyer_sms
from compte.models.compte import Compte
from document.models.perdu import DeclarationPerte
from compte.serializers.otp_serializer import (
    EnvoiOTPSerializer,
    VerificationOTPSerializer
)

MESSAGE_ECHEC_VERIFICATION = 'Code OTP invalide ou expiré.'


class OTPViewSet(viewsets.ViewSet):
    """
    Gère l'envoi et la vérification de l'OTP.
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'otp_burst'

    @swagger_auto_schema(request_body=EnvoiOTPSerializer)
    @action(detail=False, methods=['post'])
    def envoyer(self, request):
        """
        Reçoit telephone + type_compte.
        Génère et envoie l'OTP par SMS.
        """
        serializer = EnvoiOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        telephone = serializer.validated_data['telephone']
        type_compte = serializer.validated_data.get('type_compte', '')

        with transaction.atomic():
            compte, created = Compte.objects.select_for_update().get_or_create(
                telephone=telephone,
                defaults={'username': telephone, 'type_compte': type_compte},
            )
            if not compte.is_active:
                # Réponse identique pour ne pas révéler l'état du compte.
                return Response({'message': f'Code OTP envoyé au {telephone}'}, status=status.HTTP_200_OK)
            if not created and type_compte and not compte.type_compte:
                compte.type_compte = type_compte
                compte.save(update_fields=['type_compte'])
            if not compte.peut_renvoyer_otp():
                return Response(
                    {'erreur': 'Veuillez patienter avant de redemander un code.'},
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            otp = compte.generer_otp()

        try:
            envoyer_sms(telephone, f"Votre code KLATA : {otp}. Il expire dans {settings.OTP_VALIDITE_MINUTES} minutes.")
        except ErreurEnvoiSMS:
            return Response(
                {'erreur': "Le SMS n'a pas pu être envoyé. Réessayez plus tard."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        response_data = {'message': f'Code OTP envoyé au {telephone}'}
        # Développement uniquement : EXPOSE_OTP est forcé à False si DEBUG est désactivé.
        if settings.EXPOSE_OTP:
            response_data['otp'] = otp
        return Response(response_data, status=status.HTTP_200_OK)

    @swagger_auto_schema(request_body=VerificationOTPSerializer)
    @action(detail=False, methods=['post'])
    def verifier(self, request):
        """
        Reçoit telephone + otp_code.
        Vérifie le code et retourne les jetons JWT.
        """
        serializer = VerificationOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        telephone = serializer.validated_data['telephone']
        otp_code = serializer.validated_data['otp_code']

        with transaction.atomic():
            compte = Compte.objects.select_for_update().filter(telephone=telephone, is_active=True).first()
            # Même réponse que le compte existe ou non (pas d'énumération des numéros).
            if compte is None or not compte.verifier_otp(otp_code):
                return Response({'erreur': MESSAGE_ECHEC_VERIFICATION}, status=status.HTTP_400_BAD_REQUEST)

        # Les déclarations de perte faites sans compte avec ce numéro
        # rejoignent le compte, maintenant que le numéro est vérifié.
        rattachees = DeclarationPerte.objects.filter(
            perdant__isnull=True, telephone_contact=compte.telephone
        ).update(perdant=compte)

        refresh = RefreshToken.for_user(compte)
        return Response({
            'message': 'Connexion réussie',
            'type_compte': compte.type_compte,
            'declarations_rattachees': rattachees,
            'access': str(refresh.access_token),
            'refresh': str(refresh),
        }, status=status.HTTP_200_OK)
