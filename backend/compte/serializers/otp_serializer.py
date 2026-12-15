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


class ParcoursField(serializers.ChoiceField):
    """Connexion à un compte existant ou création d'un compte (connexion par défaut)."""

    def __init__(self, **kwargs):
        kwargs.setdefault('default', 'connexion')
        super().__init__(choices=['connexion', 'inscription'], **kwargs)


class EnvoiOTPSerializer(serializers.Serializer):
    """
    Reçoit le téléphone. Déclenche l'envoi du SMS OTP.
    Il n'y a pas de type de compte : le rôle appartient au dossier.
    """
    telephone = TelephoneField()
    parcours = ParcoursField()


class VerificationOTPSerializer(serializers.Serializer):
    """
    Reçoit le téléphone + code OTP.
    Vérifie le code.
    """
    telephone = TelephoneField()
    otp_code = serializers.RegexField(r'^\d{6}$', error_messages={'invalid': "Le code doit contenir 6 chiffres."})
    parcours = ParcoursField()
