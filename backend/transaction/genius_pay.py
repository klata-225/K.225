"""
Passerelle de paiement Genius Pay.

GENIUS_PAY_MODE=simulation : renvoie un lien factice (développement uniquement,
                             interdit en production par settings.py).
GENIUS_PAY_MODE=live       : appel réel de l'API, à implémenter avec la
                             documentation officielle Genius Pay.
"""
import uuid

from django.conf import settings


class ErreurPaiement(Exception):
    pass


def nouvelle_reference(prefixe):
    """Référence unique et non devinable, ex. KLT-SEQ-3f9a..."""
    return f"KLT-{prefixe}-{uuid.uuid4().hex[:24].upper()}"


def initier_paiement(reference, montant, telephone, description):
    """
    Crée la demande de paiement et renvoie le lien vers lequel
    rediriger le payeur.
    """
    mode = settings.GENIUS_PAY_MODE
    if mode == 'simulation':
        return f"https://sandbox.geniuspay.ci/pay/{reference}"
    if mode == 'live':
        raise ErreurPaiement(
            "L'intégration Genius Pay 'live' n'est pas encore implémentée "
            "(clés API et documentation officielle nécessaires)."
        )
    raise ErreurPaiement(f"GENIUS_PAY_MODE inconnu : {mode!r}")
