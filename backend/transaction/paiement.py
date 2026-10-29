"""
Passerelle de paiement Jèko (paiement en ligne, « Jèko Checkout »).

PAIEMENT_MODE=simulation : lien factice, confirmé par la route de simulation
                           (développement uniquement, interdit en production).
PAIEMENT_MODE=jeko       : appel réel de l'API Jèko.

Jèko n'a pas d'environnement de test : en mode jeko, chaque demande crée un vrai
paiement. Les montants partent en centimes (1 FCFA = 100 centimes).

Issue d'un paiement : webhook signé pour un succès (voir webhook_viewsets), et
interrogation de l'API pour le reste (services.verifier_paiements_en_attente) :
un paiement échoué n'envoie aucun webhook, et un webhook manqué n'est pas renvoyé.
"""
import hashlib
import hmac
import json
import logging
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from decimal import Decimal
from urllib.parse import quote, urlencode

from django.conf import settings

logger = logging.getLogger('klata.paiement')

# Moyens acceptés par Jèko pour un encaissement
MOYENS = ('wave', 'orange', 'mtn', 'moov', 'djamo')
# Appli plus ancienne qui n'envoie pas encore le moyen choisi
MOYEN_PAR_DEFAUT = 'wave'

MOYEN_INCONNU = "Choisissez Wave, Orange Money, MTN MoMo, Moov Money ou Djamo."
INDISPONIBLE = "Le service de paiement est momentanément indisponible. Réessayez dans quelques minutes."


class ErreurPaiement(Exception):
    pass


@dataclass
class DemandePaiement:
    lien: str
    # Identifiant de la demande chez Jèko, pour en suivre l'issue (vide en simulation)
    identifiant: str = ''


def nouvelle_reference(prefixe):
    """Référence unique et non devinable, ex. KLT-SEQ-3f9a..."""
    return f"KLT-{prefixe}-{uuid.uuid4().hex[:24].upper()}"


def lire_moyen(donnees):
    """Moyen de paiement choisi dans la requête, None s'il est inconnu."""
    moyen = (donnees.get('moyen') or MOYEN_PAR_DEFAUT).strip().lower()
    return moyen if moyen in MOYENS else None


def en_centimes(montant):
    """FCFA → centimes Jèko. Le franc CFA n'a pas de subdivision."""
    montant = Decimal(montant)
    if montant < 1 or montant != montant.to_integral_value():
        raise ErreurPaiement(f"Montant invalide : {montant} FCFA.")
    return int(montant) * 100


def en_francs(centimes):
    return Decimal(int(centimes)) / 100


def _url_retour(reference, issue):
    """Page de l'application où Jèko renvoie le payeur."""
    return f"{settings.SITE_URL.rstrip('/')}/espace/paiements?" + urlencode({'paiement': issue, 'reference': reference})


def _appeler(methode, chemin, corps=None):
    requete = urllib.request.Request(
        settings.JEKO_API_URL.rstrip('/') + chemin,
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
        try:
            code = json.loads(exc.read() or b'{}').get('id', '')
        except (ValueError, AttributeError):
            code = ''
        # Le code d'erreur Jèko (ex. business_not_enabled_for_api_access) suffit au diagnostic
        logger.error("Jèko %s %s : HTTP %s %s", methode, chemin, exc.code, code)
        raise ErreurPaiement(INDISPONIBLE) from exc
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        logger.error("Jèko %s %s injoignable : %s", methode, chemin, type(exc).__name__)
        raise ErreurPaiement(INDISPONIBLE) from exc


def initier_paiement(reference, montant, moyen=MOYEN_PAR_DEFAUT):
    """
    Crée la demande de paiement et renvoie le lien vers lequel rediriger le
    payeur, avec l'identifiant de la demande chez Jèko.
    """
    if moyen not in MOYENS:
        raise ErreurPaiement(f"Moyen de paiement inconnu : {moyen!r}")
    mode = settings.PAIEMENT_MODE
    if mode == 'simulation':
        return DemandePaiement(lien=f"https://paiement.simulation.invalid/{reference}")
    if mode != 'jeko':
        raise ErreurPaiement(f"PAIEMENT_MODE inconnu : {mode!r}")

    reponse = _appeler('POST', '/partner_api/payment_requests', {
        'storeId': settings.JEKO_STORE_ID,
        'amountCents': en_centimes(montant),
        'currency': 'XOF',
        'reference': reference,
        'paymentDetails': {
            'type': 'redirect',
            'data': {
                'paymentMethod': moyen,
                'successUrl': _url_retour(reference, 'termine'),
                'errorUrl': _url_retour(reference, 'echec'),
            },
        },
    })
    lien, identifiant = reponse.get('redirectUrl'), reponse.get('id')
    if not lien or not identifiant:
        logger.error("Jèko : demande de paiement %s sans lien ni identifiant.", reference)
        raise ErreurPaiement(INDISPONIBLE)
    return DemandePaiement(lien=lien, identifiant=identifiant)


def consulter_paiement(identifiant):
    """
    Issue d'une demande chez Jèko : (statut, montant payé en FCFA ou None).
    statut vaut 'pending', 'success' ou 'error'.
    """
    reponse = _appeler('GET', f"/partner_api/payment_requests/{quote(identifiant, safe='')}")
    montant = ((reponse.get('transaction') or {}).get('amount') or {}).get('amount')
    return reponse.get('status'), (en_francs(montant) if montant is not None else None)


def signature_valide(corps_brut, signature):
    """En-tête Jeko-Signature : HMAC-SHA256 du corps brut, en hexadécimal minuscule."""
    attendue = hmac.new(settings.JEKO_WEBHOOK_SECRET.encode(), corps_brut, hashlib.sha256).hexdigest()
    return hmac.compare_digest(attendue.encode(), (signature or '').strip().lower().encode())
