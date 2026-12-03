"""
Rattachement des déclarations de perte faites sans compte, une fois le
numéro de téléphone confirmé par un code SMS.
"""
from django.db import transaction

from document.models.perdu import DeclarationPerte
from document.signals import lancer_rapprochement_perte


def _rappeler_pieces_deja_signalees(compte, ids):
    """
    Pièces déjà annoncées par SMS avant la création du compte : la personne les
    retrouve aussi dans ses notifications (sans second SMS).
    """
    from document.matching import decouvertes_publiees
    from notification.services import notifier

    nombre = decouvertes_publiees().filter(pertes_alertees__pk__in=ids).distinct().count()
    if nombre:
        notifier(compte, 'MATCH', "Votre pièce a peut-être été retrouvée",
                 "Une pièce correspondant à votre déclaration a été trouvée. Vous pouvez la réclamer "
                 "depuis votre espace." if nombre == 1 else
                 f"{nombre} pièces correspondant à vos déclarations ont été trouvées. Vous pouvez les réclamer "
                 "depuis votre espace.", canal='PUSH')


def rattacher_declarations(compte):
    """Les déclarations laissées sous ce numéro rejoignent le compte et deviennent actives."""
    ids = list(DeclarationPerte.objects.filter(
        perdant__isnull=True, telephone_contact=compte.telephone, active=True,
    ).values_list('pk', flat=True))
    if not ids:
        return 0
    DeclarationPerte.objects.filter(pk__in=ids).update(perdant=compte, numero_verifie=True)
    _rappeler_pieces_deja_signalees(compte, ids)
    for pk in ids:
        transaction.on_commit(lambda pk=pk: lancer_rapprochement_perte(pk))
    return len(ids)
