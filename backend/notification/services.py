import logging

from django.db import transaction

from base.sms import ErreurEnvoiSMS, envoyer_sms
from notification.models.notification import Notification

logger = logging.getLogger('klata.notification')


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
        def _envoyer():
            try:
                envoyer_sms(destinataire.telephone, f"KLATA - {titre} : {message}")
            except ErreurEnvoiSMS:
                logger.warning("SMS de notification %s non envoyé.", notification.pk)
        transaction.on_commit(_envoyer)
    return notification
