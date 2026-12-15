"""
Client de l'API partenaire Jèko (https://developer.jeko.africa).

- Demande de paiement « redirect » : le payeur est envoyé chez son opérateur
  (Wave, Orange Money, MTN, Moov, Djamo), puis revient sur le site.
- Les montants de l'API sont en centimes : 1 FCFA = 100 centimes.
- Jèko n'a pas d'environnement de test : chaque appel touche la production.
- Le webhook n'est retenté que 3 fois en 3 secondes et un paiement échoué n'en
  envoie aucun : le statut est donc toujours relu par lire_demande().
"""
import hashlib
import hmac
import json
import logging
import urllib.error
import urllib.request
from decimal import Decimal

from django.conf import settings

logger = logging.getLogger('klata.paiement')

# Opérateurs proposés au payeur (valeurs de paymentDetails.data.paymentMethod)
MOYENS = {
    'wave': 'Wave',
    'orange': 'Orange Money',
    'mtn': 'MTN Mobile Money',
    'moov': 'Moov Money',
    'djamo': 'Djamo',
}

# Erreurs Jèko (error.id) dont le message peut être montré au payeur
MESSAGES_ERREUR = {
    'monthly_collection_limit_exceeded': "Le paiement en ligne est momentanément indisponible. Réessayez plus tard.",
    'unsupported_payment_method': "Ce moyen de paiement n'est pas disponible. Choisissez-en un autre.",
    'payment_failed': "Le paiement a été refusé par l'opérateur. Réessayez ou choisissez un autre moyen.",
    'transaction_failed': "Le paiement a été refusé par l'opérateur. Réessayez ou choisissez un autre moyen.",
}
MESSAGE_INDISPONIBLE = "Le service de paiement ne répond pas. Réessayez dans quelques minutes."


class ErreurJeko(Exception):
    """Échec d'un appel à Jèko ; le message peut être montré au payeur."""

    def __init__(self, message, code=''):
        super().__init__(message)
        self.code = code


def _appeler(methode, chemin, corps=None):
    requete = urllib.request.Request(
        f"{settings.JEKO_API_URL.rstrip('/')}/{chemin.lstrip('/')}",
        data=json.dumps(corps).encode() if corps is not None else None,
        method=methode,
        headers={
            'X-API-KEY': settings.JEKO_API_KEY,
            'X-API-KEY-ID': settings.JEKO_API_KEY_ID,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
    )
    try:
        with urllib.request.urlopen(requete, timeout=settings.JEKO_DELAI_SECONDES) as reponse:
            return json.loads(reponse.read() or b'{}')
    except urllib.error.HTTPError as exc:
        texte = exc.read().decode('utf-8', 'replace')[:1000]
        try:
            detail = json.loads(texte)
        except ValueError:
            detail = {}
        erreur = detail.get('error') if isinstance(detail.get('error'), dict) else {}
        code = erreur.get('id') or detail.get('id') or ''
        # Jamais les en-têtes ni la clé dans les journaux
        logger.error("Jèko %s %s : HTTP %s %s %s", methode, chemin, exc.code, code, texte)
        raise ErreurJeko(MESSAGES_ERREUR.get(code, MESSAGE_INDISPONIBLE), code) from exc
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        logger.error("Jèko %s %s injoignable : %s", methode, chemin, exc)
        raise ErreurJeko(MESSAGE_INDISPONIBLE) from exc


def en_centimes(montant):
    """FCFA -> centimes de l'API (5000 FCFA -> 500000)."""
    return int(Decimal(montant) * 100)


def creer_demande(reference, montant, moyen, url_succes, url_erreur):
    """Crée la demande de paiement ; renvoie (identifiant Jèko, lien vers lequel rediriger le payeur)."""
    demande = _appeler('POST', 'payment_requests', {
        'storeId': settings.JEKO_STORE_ID,
        'amountCents': en_centimes(montant),
        'currency': 'XOF',
        'reference': reference,
        'paymentDetails': {
            'type': 'redirect',
            'data': {'paymentMethod': moyen, 'successUrl': url_succes, 'errorUrl': url_erreur},
        },
    })
    if not demande.get('id') or not demande.get('redirectUrl'):
        logger.error("Jèko : réponse de création incomplète pour %s : %s", reference, demande)
        raise ErreurJeko(MESSAGE_INDISPONIBLE)
    return demande['id'], demande['redirectUrl']


def lire_demande(identifiant):
    """Demande de paiement telle que Jèko la connaît (status : pending, success ou error)."""
    return _appeler('GET', f'payment_requests/{identifiant}')


def montant_recu(demande):
    """Montant encaissé en FCFA d'après la transaction de la demande, ou None."""
    transaction = demande.get('transaction') or {}
    centimes = (transaction.get('amount') or {}).get('amount')
    if centimes is None:
        return None
    return Decimal(centimes) / 100


def signature_valide(corps, signature):
    """En-tête Jeko-Signature : HMAC-SHA256 hexadécimal du corps brut, avec le secret du webhook."""
    if not settings.JEKO_WEBHOOK_SECRET or not signature:
        return False
    attendue = hmac.new(settings.JEKO_WEBHOOK_SECRET.encode(), corps, hashlib.sha256).hexdigest()
    return hmac.compare_digest(attendue, signature.strip().lower())
