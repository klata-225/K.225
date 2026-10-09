"""
Reversement de la part de la police aux commissariats.

Une part est due au poste qui a gardé la pièce dès que la récompense est
libérée (pièce rendue, ou transférée à l'administration après le délai de
garde). Rien n'est dû pour un dossier remboursé. Le transfert se fait à la
main : préparer, virer, marquer versé.
"""
from django.db import transaction as db_transaction
from django.db.models import Q, Sum
from django.utils import timezone

from commissariat.models import Commissariat
from transaction.models import ReversementPolice, Transaction


class ErreurReversement(Exception):
    pass


def parts_liberees():
    """Dossiers dont la part de la police est acquise à un poste."""
    return Transaction.objects.filter(statut='libere', part_police__gt=0, depot__isnull=False)


def parts_dues():
    """Parts acquises et pas encore versées (y compris celles d'un reversement préparé)."""
    return parts_liberees().filter(Q(reversement_police__isnull=True) | Q(reversement_police__statut='a_verser'))


def parts_a_preparer():
    """Parts acquises qui ne figurent dans aucun reversement."""
    return parts_liberees().filter(reversement_police__isnull=True)


def preparer(commissariat, auteur):
    """Regroupe en un reversement toutes les parts dues au poste et pas encore prises en compte."""
    with db_transaction.atomic():
        commissariat = Commissariat.objects.select_for_update().get(pk=commissariat.pk)
        dossiers = Transaction.objects.select_for_update().filter(
            pk__in=parts_a_preparer().filter(depot__commissariat=commissariat).values('pk')
        )
        ids = [d.pk for d in dossiers]
        if not ids:
            raise ErreurReversement("Aucune part de la police à reverser à ce poste.")
        montant = Transaction.objects.filter(pk__in=ids).aggregate(total=Sum('part_police'))['total']
        reversement = ReversementPolice.objects.create(
            commissariat=commissariat, montant=montant, nombre_dossiers=len(ids), prepare_par=auteur,
        )
        # update() : les montants d'un dossier payé sont figés, seul le lien change
        Transaction.objects.filter(pk__in=ids).update(reversement_police=reversement)
    return reversement


def marquer_verse(reversement, auteur, reference):
    reference = (reference or '').strip()
    if not reference:
        raise ErreurReversement("Indiquez la référence du transfert avant de marquer le reversement versé.")
    with db_transaction.atomic():
        reversement = ReversementPolice.objects.select_for_update().get(pk=reversement.pk)
        if reversement.statut != 'a_verser':
            raise ErreurReversement("Ce reversement a déjà été traité.")
        reversement.statut = 'verse'
        reversement.reference = reference
        reversement.traite_par = auteur
        reversement.traite_le = timezone.now()
        reversement.save(update_fields=['statut', 'reference', 'traite_par', 'traite_le', 'updated_at'])
    return reversement


def annuler(reversement, auteur):
    """Reversement préparé par erreur : ses parts redeviennent à reverser."""
    with db_transaction.atomic():
        reversement = ReversementPolice.objects.select_for_update().get(pk=reversement.pk)
        if reversement.statut != 'a_verser':
            raise ErreurReversement("Seul un reversement pas encore versé peut être annulé.")
        Transaction.objects.filter(reversement_police=reversement).update(reversement_police=None)
        reversement.statut = 'annule'
        reversement.traite_par = auteur
        reversement.traite_le = timezone.now()
        reversement.save(update_fields=['statut', 'traite_par', 'traite_le', 'updated_at'])
    return reversement
