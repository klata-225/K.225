import logging

from datetime import timedelta

from django.utils import timezone

from base.sms import ErreurEnvoiSMS, envoyer_sms
from notification.models import EnvoiSMS, Notification

logger = logging.getLogger('klata.notification')


# Délais entre deux essais d'envoi d'un SMS (minutes) ; au-delà, le SMS est abandonné
DELAIS_RELANCE_SMS = [1, 5, 15, 60, 240]


def _essayer_envoi(envoi):
    """Tente l'envoi d'un SMS de la file ; en cas d'échec, programme le prochain essai."""
    maintenant = timezone.now()
    try:
        envoyer_sms(envoi.telephone, envoi.texte)
    except ErreurEnvoiSMS as exc:
        envoi.tentatives += 1
        envoi.derniere_erreur = str(exc)[:255]
        if envoi.tentatives > len(DELAIS_RELANCE_SMS):
            envoi.statut = 'abandonne'
            envoi.prochain_essai = None
            logger.error("SMS abandonné après %s essais (envoi %s).", envoi.tentatives, envoi.pk)
        else:
            envoi.prochain_essai = maintenant + timedelta(minutes=DELAIS_RELANCE_SMS[envoi.tentatives - 1])
            logger.warning("SMS non envoyé (envoi %s), nouvel essai à %s.", envoi.pk, envoi.prochain_essai)
    else:
        envoi.tentatives += 1
        envoi.statut = 'envoye'
        envoi.envoye_le = maintenant
        envoi.prochain_essai = None
        # Le texte contient des codes (DEP, RET) : il n'est plus gardé une fois envoyé
        envoi.texte = ''
    envoi.save(update_fields=['statut', 'tentatives', 'prochain_essai', 'derniere_erreur', 'envoye_le', 'texte'])


def _sms_apres_commit(telephone, texte):
    """
    Enregistre le SMS dans la file, dans la même transaction que l'opération :
    si elle est annulée, aucun SMS ne part. Rien n'est envoyé pendant la requête
    (un prestataire lent la bloquerait) : la tâche de fond (lancer_taches,
    traiter_file_sms) l'envoie au passage suivant, puis le relance en cas d'échec.
    """
    return EnvoiSMS.objects.create(telephone=telephone, texte=texte, prochain_essai=timezone.now())


def traiter_file_sms(limite=200):
    """Relance les SMS en attente dont l'heure est venue. Renvoie le nombre envoyés."""
    envoyes = 0
    dus = EnvoiSMS.objects.filter(statut='en_attente', prochain_essai__lte=timezone.now()).order_by('prochain_essai')
    for envoi in dus[:limite]:
        # Réservation : deux processus ne renvoient pas le même SMS
        if not EnvoiSMS.objects.filter(pk=envoi.pk, statut='en_attente', tentatives=envoi.tentatives).update(
            prochain_essai=timezone.now() + timedelta(minutes=5),
        ):
            continue
        envoi.refresh_from_db()
        _essayer_envoi(envoi)
        envoyes += envoi.statut == 'envoye'
    return envoyes


def notifier(destinataire, type_notif, titre, message, canal='LES_DEUX'):
    """
    Enregistre la notification (visible dans l'application) et met le SMS dans
    la file d'envoi (envoyé par la tâche de fond, jamais pendant la requête).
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
    # Compte supprimé à sa demande : numéro remplacé par une valeur non joignable
    if canal in ('SMS', 'LES_DEUX') and str(destinataire.telephone or '').startswith('+'):
        _sms_apres_commit(destinataire.telephone, f"KLATA - {titre} : {message}")
    return notification


def alerter_contact(telephone, titre, message):
    """SMS à une personne qui n'a pas encore de compte (déclaration sans compte)."""
    _sms_apres_commit(telephone, f"KLATA - {titre} : {message}")
