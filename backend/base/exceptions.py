from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


def klata_exception_handler(exc, context):
    """
    Convertit les ValidationError levées par les modèles (ex. transition de
    statut interdite) en réponse 400 au lieu d'une erreur 500.
    """
    if isinstance(exc, DjangoValidationError):
        messages = exc.message_dict if hasattr(exc, 'error_dict') else {'erreur': exc.messages}
        return Response(messages, status=status.HTTP_400_BAD_REQUEST)
    return exception_handler(exc, context)


def erreur(message, statut=status.HTTP_400_BAD_REQUEST):
    """Réponse d'erreur métier au format commun : {"erreur": "..."}."""
    return Response({'erreur': message}, status=statut)
