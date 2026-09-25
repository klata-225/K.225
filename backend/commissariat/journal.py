"""
Journal d'audit chaîné du guichet : chaque acte est horodaté et scellé par
une empreinte SHA-256 qui inclut celle de l'acte précédent.
"""
import hashlib
import json

from django.db import transaction as db_transaction
from django.utils import timezone

from commissariat.models.journal import JournalGuichet

ORIGINE = '0' * 64


def _sceller(precedente, action, champs, details, horodatage):
    contenu = json.dumps(
        {'precedente': precedente, 'action': action, **champs, 'details': details, 'horodatage': horodatage},
        sort_keys=True, ensure_ascii=False, default=str,
    )
    return hashlib.sha256(contenu.encode()).hexdigest()


def _champs(ligne):
    return {
        'commissariat': ligne.commissariat_id, 'agent': ligne.agent_id, 'compte': ligne.compte_id,
        'dossier': ligne.dossier_id, 'depot': ligne.depot_id,
    }


def journaliser(action, agent=None, depot=None, compte=None, dossier_id=None, commissariat_id=None, **details):
    """Ajoute un acte au journal, scellé avec l'empreinte du précédent."""
    with db_transaction.atomic():
        derniere = JournalGuichet.objects.select_for_update().order_by('-id').first()
        precedente = derniere.empreinte if derniere else ORIGINE
        ligne = JournalGuichet(
            action=action,
            commissariat_id=commissariat_id or (agent.commissariat_id if agent else depot.commissariat_id if depot else None),
            agent_id=agent.pk if agent else None,
            compte_id=compte.pk if compte else None,
            dossier_id=dossier_id or (depot.dossier_id if depot else None),
            depot_id=depot.pk if depot else None,
            details=details,
            created_at=timezone.now(),
            empreinte_precedente=precedente,
        )
        ligne.empreinte = _sceller(precedente, action, _champs(ligne), details, ligne.created_at.isoformat())
        ligne.save()
    return ligne


def verifier_chaine():
    """Recalcule toute la chaîne ; renvoie (nombre d'actes, identifiant de la première ligne altérée ou None)."""
    precedente = ORIGINE
    nombre = 0
    for ligne in JournalGuichet.objects.order_by('id').iterator():
        nombre += 1
        attendue = _sceller(precedente, ligne.action, _champs(ligne), ligne.details, ligne.created_at.isoformat())
        if ligne.empreinte_precedente != precedente or ligne.empreinte != attendue:
            return nombre, ligne.pk
        precedente = ligne.empreinte
    return nombre, None
