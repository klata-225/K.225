from rest_framework import serializers
from base.utils import normaliser_telephone, valider_telephone_ci


class TelephoneField(serializers.CharField):
    """Téléphone ivoirien normalisé (+225 et 10 chiffres, espaces ignorés)."""

    def __init__(self, **kwargs):
        kwargs.setdefault('max_length', 25)
        super().__init__(**kwargs)
        self.validators.append(valider_telephone_ci)

    def to_internal_value(self, data):
        return normaliser_telephone(super().to_internal_value(data))


class EnvoiOTPSerializer(serializers.Serializer):
    """
    Reçoit le téléphone et le type de compte.
    Déclenche l'envoi du SMS OTP.
    """
    telephone = TelephoneField()
    # Facultatif : le rôle appartient au dossier, pas au compte
    type_compte = serializers.ChoiceField(
        choices=['INVENTEUR', 'PERDANT'],
        required=False,
    )


class VerificationOTPSerializer(serializers.Serializer):
    """
    Reçoit le téléphone + code OTP.
    Vérifie le code.
    """
    telephone = TelephoneField()
    otp_code = serializers.RegexField(r'^\d{6}$', error_messages={'invalid': "Le code doit contenir 6 chiffres."})
