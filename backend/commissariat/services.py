"""
Opérations du guichet : dépôt de la pièce par la personne qui l'a trouvée,
puis restitution au propriétaire avec décharge signée depuis son compte.

Restitution en trois temps (noms repris par le frontend) :
1. reclamation : l'agent saisit le code RET présenté par le propriétaire ;
2. valider : l'agent vérifie la pièce d'identité et obtient un QR code de décharge ;
3. le propriétaire scanne le QR avec son téléphone connecté à KLATA (signer_decharge),
   puis l'agent confirme la remise (confirmer-scan) : la récompense est libérée.
"""
import logging
import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.db import transaction as db_transaction
from django.utils import timezone

from commissariat.journal import journaliser
from commissariat.models import Alerte, Depot
from notification.services import notifier
from transaction import services as services_dossier
from transaction.models.transaction import Transaction

ErreurMetier = services_dossier.ErreurMetier
logger = logging.getLogger('klata.guichet')


class GuichetBloque(ErreurMetier):
    """Trop de codes inconnus saisis : l'agent est bloqué temporairement."""


def _cle_echecs(agent):
    return f"klata:guichet:echecs:{agent.pk}"


def verifier_guichet_ouvert(agent):
    if cache.get(_cle_echecs(agent), 0) >= settings.GUICHET_ECHECS_MAX_HEURE:
        raise GuichetBloque("Trop de codes inconnus saisis. Réessayez dans une heure ou contactez KLATA.")


def _code_inconnu(agent, code):
    """Compte les codes inconnus par agent (protection contre les essais au hasard)."""
    cle = _cle_echecs(agent)
    cache.add(cle, 0, timeout=3600)
    try:
        echecs = cache.incr(cle)
    except ValueError:
        cache.set(cle, 1, timeout=3600)
        echecs = 1
    # Empreinte seulement : un code saisi peut être un vrai code DEP ou RET d'un autre poste
    from base.chiffrement import empreinte
    logger.warning("Code inconnu au guichet : agent %s (%s), code (empreinte) %s, %s échec(s) sur l'heure.",
                   agent.matricule, agent.commissariat.code, empreinte(str(code))[:12] or '-', echecs)
    if echecs >= settings.GUICHET_ECHECS_MAX_HEURE:
        logger.error("Agent %s bloqué au guichet après %s codes inconnus.", agent.matricule, echecs)


def normaliser_code(code):
    """'dep 482913', 'DEP-482913', 'DEP482913' -> 'DEP-482913'."""
    brut = re.sub(r'[^A-Za-z0-9]', '', code or '').upper()
    if re.fullmatch(r'(DEP|RET)\d{6}', brut):
        return f"{brut[:3]}-{brut[3:]}"
    return brut


def trouver_dossier(code, agent):
    """
    Dossier visible par cet agent :
    - code DEP : dossier payé en attente de dépôt, ou déjà déposé dans son poste ;
    - code RET : pièce gardée dans son poste.
    Un dossier clos (libéré, remboursé) n'est plus consultable.
    """
    verifier_guichet_ouvert(agent)
    code = normaliser_code(code)
    dossier = None
    if code.startswith('DEP-'):
        dossier = Transaction.objects.filter(code_depot=code, active=True, statut='en_sequestre').first()
        depot = dossier.depot_actuel if dossier else None
        if depot is not None and depot.commissariat_id != agent.commissariat_id:
            dossier = None
    elif code.startswith('RET-'):
        dossier = Transaction.objects.filter(
            code_retrait=code, active=True, statut='en_sequestre',
            depot__statut='en_garde', depot__commissariat=agent.commissariat,
        ).first()
    if dossier is None:
        _code_inconnu(agent, code)
    else:
        logger.info("Consultation au guichet : agent %s (%s), dossier %s.",
                    agent.matricule, agent.commissariat.code, dossier.pk)
    return dossier


# --- Dépôt ---------------------------------------------------------------------

def deposer(agent, code_depot, etat_piece, numero_piece_deposant, photo=None):
    """La personne qui a trouvé la pièce la remet au poste avec son code DEP."""
    verifier_guichet_ouvert(agent)
    code = normaliser_code(code_depot)
    if not code.startswith('DEP-'):
        raise ErreurMetier("Saisissez le code de dépôt (DEP-XXXXXX) de la personne qui a trouvé la pièce.")
    with db_transaction.atomic():
        dossier = Transaction.objects.select_for_update().filter(code_depot=code, active=True).first()
        if dossier is None:
            _code_inconnu(agent, code)
            raise ErreurMetier("Aucun dossier ne correspond à ce code.")
        if dossier.depot_actuel is not None:
            raise ErreurMetier("Cette pièce a déjà été déposée.")
        if dossier.statut == 'libere':
            raise ErreurMetier("Ce dossier est clôturé.")
        if dossier.statut != 'en_sequestre':
            raise ErreurMetier("La récompense de ce dossier n'est pas consignée : le dépôt est impossible.")

        logger.info("Dépôt enregistré : agent %s (%s), dossier %s.",
                    agent.matricule, agent.commissariat.code, dossier.pk)
        depot = Depot.objects.create(
            dossier=dossier,
            commissariat=agent.commissariat,
            agent_depot=agent,
            etat_piece=etat_piece,
            numero_piece_deposant=numero_piece_deposant.strip(),
            photo_depot=photo,
        )
        journaliser('depot', agent=agent, depot=depot, etat=etat_piece, photo=bool(photo))

        # Pièce signalée volée à la police : elle reste au poste, dossier en litige
        decouverte = dossier.declaration_decouverte
        if decouverte and _signalee_volee(decouverte):
            depot.statut = 'litige'
            depot.save(update_fields=['statut', 'updated_at'])
            journaliser('depot_signale_vol', agent=agent, depot=depot)
            logger.warning("Dépôt %s : pièce signalée volée, dossier %s en litige.", depot.pk, dossier.pk)
            return depot

        notifier(dossier.perdant, 'RDV', "Votre pièce est au commissariat",
                 f"Votre pièce vous attend au {agent.commissariat.libelle} ({agent.commissariat.adresse}). "
                 f"Présentez-vous avec une pièce d'identité et votre code de retrait {dossier.code_retrait}.")
        notifier(dossier.inventeur, 'RDV', "Dépôt enregistré",
                 f"Merci ! Votre dépôt au {agent.commissariat.libelle} est enregistré. La récompense vous sera "
                 f"versée dès que le propriétaire aura récupéré sa pièce.")
    return depot


# --- Restitution -----------------------------------------------------------------

def _signalee_volee(decouverte):
    """Une alerte « pièce volée » active porte le même nom (normalisé) que la pièce déposée."""
    from base.utils import normaliser_nom
    for alerte in Alerte.objects.filter(active=True, est_vol=True).exclude(statut='localise'):
        if normaliser_nom(alerte.nom_proprietaire) == decouverte.nom_normalise:
            return True
    return False


def _depot_au_guichet(agent, depot_id):
    depot = Depot.objects.select_for_update().select_related('dossier').filter(pk=depot_id).first()
    if depot is None or depot.commissariat_id != agent.commissariat_id:
        raise ErreurMetier("Cette pièce n'est pas gardée dans votre poste.")
    if depot.statut != 'en_garde':
        raise ErreurMetier("Cette pièce a déjà été restituée.")
    return depot


MESSAGE_RET_INCONNU = "Aucune pièce en garde ne correspond à ce code."


def ouvrir_restitution(agent, code_retrait):
    """Le propriétaire se présente avec son code RET : on retrouve la pièce gardée ici."""
    verifier_guichet_ouvert(agent)
    code = normaliser_code(code_retrait)
    if not code.startswith('RET-'):
        raise ErreurMetier("Saisissez le code de retrait (RET-XXXXXX) du propriétaire.")
    dossier = Transaction.objects.filter(code_retrait=code, active=True).first()
    depot = dossier.depot_actuel if dossier else None
    # Pièce gardée dans un autre poste : traité comme un code inconnu (même message,
    # même compteur de blocage), pour ne pas révéler qu'un code RET existe ailleurs.
    if depot is None or depot.commissariat_id != agent.commissariat_id:
        _code_inconnu(agent, code)
        raise ErreurMetier(MESSAGE_RET_INCONNU)
    with db_transaction.atomic():
        depot = _depot_au_guichet(agent, depot.pk)
        journaliser('consultation_restitution', agent=agent, depot=depot)
        return depot


def valider_restitution(agent, depot_id, numero_piece_proprietaire):
    """
    L'agent a comparé la pièce d'identité du propriétaire avec le dossier :
    un QR code de décharge, valable quelques minutes, est généré.
    """
    with db_transaction.atomic():
        depot = _depot_au_guichet(agent, depot_id)
        depot.agent_restitution = agent
        depot.numero_piece_proprietaire = numero_piece_proprietaire.strip()
        depot.jeton_decharge = secrets.token_urlsafe(24)
        depot.jeton_expire_le = timezone.now() + timedelta(minutes=settings.DECHARGE_VALIDITE_MINUTES)
        depot.decharge_signee_le = None
        depot.save(update_fields=[
            'agent_restitution', 'numero_piece_proprietaire', 'jeton_decharge',
            'jeton_expire_le', 'decharge_signee_le', 'updated_at',
        ])
        journaliser('identite_verifiee', agent=agent, depot=depot)
    return depot


def signer_decharge(proprietaire, jeton):
    """
    Le propriétaire scanne le QR avec son téléphone connecté : seul le compte
    du propriétaire du dossier peut signer, ce qui prouve sa présence.
    """
    with db_transaction.atomic():
        depot = Depot.objects.select_for_update().select_related('dossier').filter(
            jeton_decharge=jeton, statut='en_garde'
        ).first() if jeton else None
        if depot is None or depot.jeton_expire_le is None or depot.jeton_expire_le < timezone.now():
            raise ErreurMetier("Ce QR code n'est plus valable. Demandez à l'agent d'en générer un nouveau.")
        if depot.dossier.perdant_id != proprietaire.pk:
            raise ErreurMetier("Seul le propriétaire de la pièce peut signer cette décharge.")
        depot.decharge_signee_le = timezone.now()
        depot.save(update_fields=['decharge_signee_le', 'updated_at'])
        journaliser('decharge_signee', depot=depot, compte=proprietaire)
    return depot


MOTIF_NON_CONFORME = "la pièce déposée ne correspond pas à votre dossier"


def declarer_non_conforme(agent, depot_id, remarque=''):
    """
    Au guichet, la pièce gardée ne correspond pas au dossier (ce n'est pas celle
    du propriétaire) : tout est annulé. Le dossier passe en « remboursé », la
    pièce reste au poste (dépôt en litige), la perte du propriétaire repart en
    recherche et la personne qui a déposé la pièce ne touche rien.
    """
    with db_transaction.atomic():
        depot = _depot_au_guichet(agent, depot_id)
        dossier = depot.dossier
        depot.jeton_decharge = ''
        depot.agent_restitution = agent
        depot.save(update_fields=['jeton_decharge', 'agent_restitution', 'updated_at'])
        journaliser('non_conforme', agent=agent, depot=depot, remarque=remarque.strip()[:200])
        services_dossier.rembourser(dossier.pk, motif=MOTIF_NON_CONFORME, forcer=True)
        notifier(dossier.inventeur, 'PAIEMENT', "Dossier annulé",
                 f"La pièce que vous avez déposée au {depot.commissariat.libelle} ne correspond pas au dossier : "
                 f"le dossier est annulé et aucune récompense n'est versée.")
        logger.warning("Dépôt %s déclaré non conforme par l'agent %s : dossier %s annulé.",
                       depot.pk, agent.matricule, dossier.pk)
    depot.refresh_from_db()
    return depot


def confirmer_restitution(agent, depot_id):
    """La décharge est signée : la pièce est remise et la récompense libérée."""
    with db_transaction.atomic():
        depot = _depot_au_guichet(agent, depot_id)
        if depot.decharge_signee_le is None:
            raise ErreurMetier("Le propriétaire n'a pas encore signé la décharge avec son téléphone.")
        depot.statut = 'restituee'
        depot.date_restitution = timezone.now()
        depot.agent_restitution = agent
        depot.jeton_decharge = ''
        depot.save(update_fields=['statut', 'date_restitution', 'agent_restitution', 'jeton_decharge', 'updated_at'])
        services_dossier.liberer(depot.dossier_id)
        journaliser('restitution', agent=agent, depot=depot)
        notifier(depot.dossier.perdant, 'LIBERATION', "Pièce récupérée",
                 f"Vous avez récupéré votre pièce au {depot.commissariat.libelle}. Merci d'avoir utilisé KLATA.")
    return depot
