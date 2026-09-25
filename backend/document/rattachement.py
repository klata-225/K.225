"""
Rattachement des déclarations de perte faites sans compte, une fois le
numéro de téléphone confirmé par un code SMS.
"""
from django.db import transaction

from document.models.perdu import DeclarationPerte
from document.signals import lancer_rapprochement_perte


def rattacher_declarations(compte):
    """Les déclarations laissées sous ce numéro rejoignent le compte et deviennent actives."""
    ids = list(DeclarationPerte.objects.filter(
        perdant__isnull=True, telephone_contact=compte.telephone, active=True,
    ).values_list('pk', flat=True))
    if not ids:
        return 0
    DeclarationPerte.objects.filter(pk__in=ids).update(perdant=compte, numero_verifie=True)
    for pk in ids:
        transaction.on_commit(lambda pk=pk: lancer_rapprochement_perte(pk))
    return len(ids)
