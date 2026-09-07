from rest_framework import serializers
from backend.compte.models.compte import Compte


class EnvoiOTPSerializer(serializers.Serializer):
    """
    Reçoit le téléphone et le type de compte.
    Déclenche l'envoi du SMS OTP.
    """
    telephone = serializers.CharField(max_length=20)
    type_compte = serializers.ChoiceField(
        choices=['INVENTEUR', 'PERDANT']
    )

    def validate_telephone(self, valeur):
        """
        Vérifie que le numéro commence par +225
        (indicatif Côte d'Ivoire)
        """
        if not valeur.startswith('+225'):
            raise serializers.ValidationError(
                "Le numéro doit commencer par +225"
            )
        return valeur


class VerificationOTPSerializer(serializers.Serializer):
    """
    Reçoit le téléphone + code OTP.
    Vérifie le code et crée le compte.
    """
    telephone = serializers.CharField(max_length=20)
    otp_code = serializers.CharField(max_length=6)
    type_compte = serializers.ChoiceField(
        choices=['INVENTEUR', 'PERDANT']
    )
    ville = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True
    )