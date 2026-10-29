"""
Prestataire de paiement, choisi par PAIEMENT_MODE :

- simulation : lien factice, confirmé par la route de simulation (développement
               et tests ; interdit en production par settings.py) ;
- jeko       : API Jèko (transaction/jeko.py). Le payeur choisit son opérateur.
"""
import logging
import uuid
from dataclasses import dataclass
from datetime import timedelta
from urllib.parse import urlencode

from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from transaction import jeko
from transaction.models import ReferencePaiement
from transaction.services import ErreurMetier, traiter_notification_paiement

logger = logging.getLogger('klata.paiement')

# Paiements Jèko relus par la tâche planifiée : assez vieux pour laisser le
# webhook arriver, assez récents pour qu'un paiement reste possible
VERIFICATION_APRES = timedelta(minutes=2)
VERIFICATION_PENDANT = timedelta(hours=48)


class ErreurPaiement(Exception):
    pass


@dataclass
class DemandePaiement:
    lien: str
    # Identifiant de la demande chez le prestataire (vide en simulation)
    id_prestataire: str = ''


def nouvelle_reference(prefixe):
    """Référence unique et non devinable, ex. KLT-SEQ-3F9A..."""
    return f"KLT-{prefixe}-{uuid.uuid4().hex[:24].upper()}"


def moyen_choisi(donnees):
    """
    Opérateur choisi par le payeur (champ « moyen »). Obligatoire avec Jèko ;
    facultatif en simulation. Lève ErreurPaiement si absent ou inconnu.
    """
    moyen = str(donnees.get('moyen') or '').strip().lower()
    if moyen and moyen not in jeko.MOYENS:
        raise ErreurPaiement(f"Moyen de paiement inconnu. Choisissez parmi : {', '.join(jeko.MOYENS.values())}.")
    if not moyen and settings.PAIEMENT_MODE == 'jeko':
        raise ErreurPaiement(f"Choisissez votre moyen de paiement : {', '.join(jeko.MOYENS.values())}.")
    return moyen


def reference_du_payeur(compte, reference):
    """Référence de paiement dont ce compte est le payeur, ou None."""
    return ReferencePaiement.objects.filter(
        Q(dossier__perdant=compte) | Q(lot__perdant=compte) | Q(paiement_declaration__inventeur=compte),
        reference=reference,
    ).first()


def url_retour(reference, issue):
    """Page du site où revient le payeur ; le site y demande ensuite le statut réel du paiement."""
    return f"{settings.SITE_URL.rstrip('/')}/espace?{urlencode({'paiement': issue, 'reference': reference})}"


def initier_paiement(reference, montant, moyen):
    """Crée la demande de paiement et renvoie le lien vers lequel rediriger le payeur."""
    mode = settings.PAIEMENT_MODE
    if mode == 'simulation':
        return DemandePaiement(lien=f"https://paiement.simulation.invalid/{reference}")
    if mode == 'jeko':
        try:
            identifiant, lien = jeko.creer_demande(
                reference, montant, moyen, url_retour(reference, 'ok'), url_retour(reference, 'echec'),
            )
        except jeko.ErreurJeko as exc:
            raise ErreurPaiement(str(exc)) from exc
        return DemandePaiement(lien=lien, id_prestataire=identifiant)
    raise ErreurPaiement(f"PAIEMENT_MODE inconnu : {mode!r}")


def verifier_paiement(ref):
    """
    Relit chez Jèko le statut de la demande et l'applique (idempotent : une
    référence déjà traitée ne change plus). Seule source de vérité : le webhook
    ne sert qu'à déclencher cette lecture, et un échec n'envoie aucun webhook.
    Renvoie le statut de la référence ; lève ErreurPaiement si Jèko ne répond pas.
    """
    if settings.PAIEMENT_MODE != 'jeko' or not ref.id_prestataire or ref.statut not in ('en_attente', 'echoue'):
        return ref.statut
    try:
        demande = jeko.lire_demande(ref.id_prestataire)
    except jeko.ErreurJeko as exc:
        raise ErreurPaiement(str(exc)) from exc
    if demande.get('reference') != ref.reference:
        logger.error("Jèko : la demande %s ne porte pas la référence %s.", ref.id_prestataire, ref.reference)
        raise ErreurPaiement(jeko.MESSAGE_INDISPONIBLE)

    statut = demande.get('status')
    if statut == 'success':
        montant = jeko.montant_recu(demande)
        if montant is None:
            logger.error("Jèko : paiement %s réussi sans montant de transaction.", ref.reference)
            return ref.statut
        traiter_notification_paiement(ref.reference, True, montant)
    elif statut == 'error':
        traiter_notification_paiement(ref.reference, False, ref.montant)
    ref.refresh_from_db(fields=['statut'])
    return ref.statut


def verifier_paiements_en_attente(maintenant=None):
    """
    Tâche planifiée : relit les paiements Jèko restés en attente (webhook perdu,
    payeur qui n'est pas revenu sur le site). Renvoie (relus, conclus).
    """
    if settings.PAIEMENT_MODE != 'jeko':
        return 0, 0
    maintenant = maintenant or timezone.now()
    relus = conclus = 0
    for ref in ReferencePaiement.objects.filter(
        statut='en_attente', created_at__lte=maintenant - VERIFICATION_APRES,
        created_at__gte=maintenant - VERIFICATION_PENDANT,
    ).exclude(id_prestataire=''):
        relus += 1
        try:
            if verifier_paiement(ref) != 'en_attente':
                conclus += 1
        except (ErreurPaiement, ErreurMetier) as exc:
            logger.error("Vérification du paiement %s impossible : %s", ref.reference, exc)
    return relus, conclus
