"""
Envoi de SMS.

SMS_BACKEND=console        : le message est écrit dans les logs (développement).
SMS_BACKEND=africastalking : envoi réel via l'API Africa's Talking.

Journaux : jamais le numéro complet (masqué, « +225 07••••••44 ») ni les codes
contenus dans le texte (OTP, DEP, RET), y compris en mode console. En
développement, le code de connexion s'obtient avec EXPOSE_OTP=True.
"""
import json
import logging
import re
import urllib.parse
import urllib.request

from django.conf import settings

logger = logging.getLogger('klata.sms')

AFRICASTALKING_URL = 'https://api.africastalking.com/version1/messaging'


class ErreurEnvoiSMS(Exception):
    pass


def masquer_telephone(telephone):
    """'+2250700000044' -> '+225 07••••••44' : assez pour reconnaître une ligne, pas pour l'appeler."""
    chiffres = re.sub(r'\D', '', str(telephone or ''))
    if str(telephone or '').startswith('+225') and len(chiffres) == 13:
        local = chiffres[3:]
        return f"+225 {local[:2]}{'•' * 6}{local[-2:]}"
    if len(chiffres) <= 4:
        return '•' * len(chiffres)
    return f"{'•' * (len(chiffres) - 2)}{chiffres[-2:]}"


def masquer_codes(texte):
    """Remplace les suites de 4 chiffres ou plus (codes OTP, DEP-, RET-, montants compris) par des points."""
    return re.sub(r'\d{4,}', lambda m: '•' * len(m.group()), str(texte or ''))


def envoyer_sms(telephone, message):
    backend = settings.SMS_BACKEND
    if backend == 'console':
        logger.info("[SMS console] à %s : %s", masquer_telephone(telephone), masquer_codes(message))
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
        logger.exception("Échec d'envoi SMS vers %s", masquer_telephone(telephone))
        raise ErreurEnvoiSMS("Le SMS n'a pas pu être envoyé.") from exc
    destinataires = corps.get('SMSMessageData', {}).get('Recipients', [])
    if not destinataires or destinataires[0].get('status') != 'Success':
        # Ni le numéro ni le texte : seulement le statut renvoyé par le prestataire
        statut = destinataires[0].get('status') if destinataires else corps.get('SMSMessageData', {}).get('Message')
        logger.error("SMS refusé par Africa's Talking vers %s : %s", masquer_telephone(telephone), statut)
        raise ErreurEnvoiSMS("Le SMS n'a pas pu être envoyé.")
