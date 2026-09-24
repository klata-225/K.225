"""
Envoi de SMS.

SMS_BACKEND=console        : le message est écrit dans les logs (développement).
SMS_BACKEND=africastalking : envoi réel via l'API Africa's Talking.
"""
import json
import logging
import urllib.parse
import urllib.request

from django.conf import settings

logger = logging.getLogger('klata.sms')

AFRICASTALKING_URL = 'https://api.africastalking.com/version1/messaging'


class ErreurEnvoiSMS(Exception):
    pass


def envoyer_sms(telephone, message):
    backend = settings.SMS_BACKEND
    if backend == 'console':
        logger.info("[SMS console] à %s : %s", telephone, message)
        return
    if backend == 'africastalking':
        _envoyer_africastalking(telephone, message)
        return
    raise ErreurEnvoiSMS(f"SMS_BACKEND inconnu : {backend!r}")


def _envoyer_africastalking(telephone, message):
    if not settings.AFRICASTALKING_USERNAME or not settings.AFRICASTALKING_API_KEY:
        raise ErreurEnvoiSMS("AFRICASTALKING_USERNAME et AFRICASTALKING_API_KEY sont requis.")
    donnees = {
        'username': settings.AFRICASTALKING_USERNAME,
        'to': telephone,
        'message': message,
    }
    if settings.AFRICASTALKING_SENDER_ID:
        donnees['from'] = settings.AFRICASTALKING_SENDER_ID
    requete = urllib.request.Request(
        AFRICASTALKING_URL,
        data=urllib.parse.urlencode(donnees).encode(),
        headers={
            'apiKey': settings.AFRICASTALKING_API_KEY,
            'Accept': 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(requete, timeout=10) as reponse:
            corps = json.loads(reponse.read().decode() or '{}')
    except Exception as exc:
        logger.exception("Échec d'envoi SMS vers %s", telephone)
        raise ErreurEnvoiSMS("Le SMS n'a pas pu être envoyé.") from exc
    destinataires = corps.get('SMSMessageData', {}).get('Recipients', [])
    if not destinataires or destinataires[0].get('status') != 'Success':
        logger.error("SMS refusé par Africa's Talking : %s", corps)
        raise ErreurEnvoiSMS("Le SMS n'a pas pu être envoyé.")
