"""
Déclenche le rapprochement automatique après l'enregistrement d'une
déclaration, une fois la transaction de base de données validée.
"""
import logging

from django.conf import settings
from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from document.matching import rapprocher_decouverte, rapprocher_perte
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte

logger = logging.getLogger('klata.matching')


def _executer(fonction, instance_id):
    try:
        fonction(instance_id)
    except Exception:
        # Un échec du rapprochement ne doit pas faire échouer la déclaration.
        logger.exception("Échec du rapprochement pour %s(%s)", fonction.__name__, instance_id)


def lancer_rapprochement_perte(perte_id):
    _executer(rapprocher_perte, perte_id)


def perte_joignable(perte):
    """Compte vérifié, ou déclaration sans compte avec un numéro à prévenir par SMS."""
    return perte.numero_verifie or (perte.perdant_id is None and bool(perte.telephone_contact))


@receiver(post_save, sender=DeclarationPerte)
def match_declaration_perte(sender, instance, **kwargs):
    if instance.statut != 'en_recherche' or not instance.active or not perte_joignable(instance):
        return
    transaction.on_commit(lambda: lancer_rapprochement_perte(instance.pk))


def lancer_rapprochement_decouverte(decouverte_id):
    _executer(rapprocher_decouverte, decouverte_id)


def est_publiee(decouverte):
    """Une pièce trouvée n'est publiée qu'une fois ses frais d'annonce payés (si exigés)."""
    return decouverte.frais_payes or not settings.FRAIS_DECLARATION_OBLIGATOIRES


@receiver(post_save, sender=DeclarationDecouverte)
def match_declaration_decouverte(sender, instance, **kwargs):
    if instance.statut != 'en_attente' or not instance.active or not est_publiee(instance):
        return
    transaction.on_commit(lambda: lancer_rapprochement_decouverte(instance.pk))
