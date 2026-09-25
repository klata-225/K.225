"""
Format d'erreur unique de l'API :

    {"erreur": "Message lisible en français"}
    {"erreur": "Message du premier champ en erreur", "champs": {"champ": ["message", ...]}}

Le frontend affiche toujours `erreur` ; `champs` sert à placer les messages
sous les champs d'un formulaire.
"""
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

MESSAGES = {
    status.HTTP_401_UNAUTHORIZED: "Connectez-vous pour continuer.",
    status.HTTP_403_FORBIDDEN: "Vous n'avez pas accès à cette ressource.",
    status.HTTP_404_NOT_FOUND: "Ressource introuvable.",
    status.HTTP_405_METHOD_NOT_ALLOWED: "Action non autorisée.",
}


def erreur(message, statut=status.HTTP_400_BAD_REQUEST):
    """Réponse d'erreur métier au format commun : {"erreur": "..."}."""
    return Response({'erreur': message}, status=statut)


def _premier_message(detail):
    """Premier message lisible d'une structure d'erreurs DRF (dict, liste ou texte)."""
    if isinstance(detail, dict):
        for valeur in detail.values():
            return _premier_message(valeur)
        return "Données invalides."
    if isinstance(detail, (list, tuple)):
        return _premier_message(detail[0]) if detail else "Données invalides."
    return str(detail)


def _reponse_validation(detail, statut=status.HTTP_400_BAD_REQUEST):
    corps = {'erreur': _premier_message(detail)}
    if isinstance(detail, dict):
        champs = {cle: val for cle, val in detail.items() if cle != 'non_field_errors'}
        if champs:
            corps['champs'] = champs
    return Response(corps, status=statut)


def klata_exception_handler(exc, context):
    # Règles des modèles (ex. transition de statut interdite) : 400 au lieu de 500
    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, 'error_dict') else exc.messages
        return _reponse_validation(detail)
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    reponse = exception_handler(exc, context)
    if reponse is None:
        return None
    if isinstance(exc, exceptions.ValidationError):
        return _reponse_validation(exc.detail, reponse.status_code)

    message = str(getattr(exc, 'detail', '') or '')
    # Messages par défaut de DRF (génériques, parfois en anglais) remplacés par les nôtres
    par_defaut = message == str(getattr(type(exc), 'default_detail', ''))
    if not message or par_defaut or isinstance(exc, (exceptions.NotFound, exceptions.MethodNotAllowed)):
        message = MESSAGES.get(reponse.status_code, message or "Erreur.")
    reponse.data = {'erreur': message}
    return reponse
