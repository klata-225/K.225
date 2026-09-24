import logging

from django.db import transaction

from base.sms import ErreurEnvoiSMS, envoyer_sms
from notification.models.notification import Notification

logger = logging.getLogger('klata.notification')


def _sms_apres_commit(telephone, texte):
    def _envoyer():
        try:
            envoyer_sms(telephone, texte)
        except ErreurEnvoiSMS:
            logger.warning("SMS non envoyé à %s.", telephone)
    transaction.on_commit(_envoyer)


def notifier(destinataire, type_notif, titre, message, canal='LES_DEUX'):
    """
    Enregistre la notification (visible dans l'application) et envoie le SMS
    une fois la transaction de base de données validée.
    L'envoi Push (Firebase) n'est pas encore branché.
    """
    if destinataire is None:
        return None
    notification = Notification.objects.create(
        destinataire=destinataire,
        titre=titre,
        message=message,
        type_notif=type_notif,
        canal=canal,
    )
    if canal in ('SMS', 'LES_DEUX') and destinataire.telephone:
        _sms_apres_commit(destinataire.telephone, f"KLATA - {titre} : {message}")
    return notification


def alerter_contact(telephone, titre, message):
    """SMS à une personne qui n'a pas encore de compte (déclaration sans compte)."""
    _sms_apres_commit(telephone, f"KLATA - {titre} : {message}")
