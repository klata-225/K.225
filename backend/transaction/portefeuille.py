"""
Portefeuille de la personne qui a trouvé des pièces : récompenses libérées,
moins les retraits demandés ou payés. Les retraits sont traités à la main par
l'administration en attendant l'API de versement Genius Pay.
"""
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction as db_transaction
from django.db.models import Sum
from django.utils import timezone

from notification.services import notifier
from transaction.models import Retrait, Transaction


class ErreurRetrait(Exception):
    pass


def _somme(queryset, champ):
    return queryset.aggregate(total=Sum(champ))['total'] or Decimal('0')


def solde(compte):
    gagne = _somme(Transaction.objects.filter(inventeur=compte, statut='libere'), 'montant_inventeur')
    retire = _somme(Retrait.objects.filter(inventeur=compte, statut__in=('demande', 'paye')), 'montant')
    a_venir = _somme(Transaction.objects.filter(inventeur=compte, statut='en_sequestre', active=True),
                     'montant_inventeur')
    return {
        'disponible': gagne - retire,
        'a_venir': a_venir,
        'total_gagne': gagne,
        'total_retire': _somme(Retrait.objects.filter(inventeur=compte, statut='paye'), 'montant'),
        'retraits_en_cours': _somme(Retrait.objects.filter(inventeur=compte, statut='demande'), 'montant'),
        'retrait_minimum': Decimal(settings.RETRAIT_MINIMUM),
    }


def demander_retrait(compte, montant, operateur, telephone):
    """Crée une demande de retrait si le solde le permet (compte verrouillé : pas de double retrait)."""
    montant = Decimal(montant)
    if not (compte.piece_identite_recto and compte.piece_identite_verso):
        raise ErreurRetrait(
            "Ajoutez votre pièce d'identité (recto et verso) dans votre profil : KLATA la vérifie avant "
            "le premier versement."
        )
    if montant < settings.RETRAIT_MINIMUM:
        raise ErreurRetrait(f"Le retrait minimum est de {settings.RETRAIT_MINIMUM} FCFA.")
    with db_transaction.atomic():
        get_user_model().objects.select_for_update().get(pk=compte.pk)
        if montant > solde(compte)['disponible']:
            raise ErreurRetrait("Solde insuffisant.")
        return Retrait.objects.create(inventeur=compte, montant=montant, operateur=operateur, telephone=telephone)


def marquer_paye(retrait, admin, reference=''):
    with db_transaction.atomic():
        retrait = Retrait.objects.select_for_update().get(pk=retrait.pk)
        if retrait.statut != 'demande':
            raise ErreurRetrait("Ce retrait a déjà été traité.")
        if not retrait.inventeur.identite_verifiee:
            raise ErreurRetrait("Vérifiez d'abord la pièce d'identité de cette personne (fiche du compte).")
        retrait.statut = 'paye'
        retrait.reference_operateur = reference
        retrait.traite_par = admin
        retrait.traite_le = timezone.now()
        retrait.save(update_fields=['statut', 'reference_operateur', 'traite_par', 'traite_le', 'updated_at'])
        notifier(retrait.inventeur, 'PAIEMENT', "Retrait effectué",
                 f"Votre retrait de {retrait.montant} FCFA vers {retrait.get_operateur_display()} a été effectué.")
    return retrait


def rejeter(retrait, admin, motif):
    with db_transaction.atomic():
        retrait = Retrait.objects.select_for_update().get(pk=retrait.pk)
        if retrait.statut != 'demande':
            raise ErreurRetrait("Ce retrait a déjà été traité.")
        retrait.statut = 'rejete'
        retrait.motif_rejet = motif
        retrait.traite_par = admin
        retrait.traite_le = timezone.now()
        retrait.save(update_fields=['statut', 'motif_rejet', 'traite_par', 'traite_le', 'updated_at'])
        notifier(retrait.inventeur, 'PAIEMENT', "Retrait rejeté",
                 f"Votre retrait de {retrait.montant} FCFA n'a pas pu être effectué : {motif}. "
                 f"Le montant est de nouveau disponible dans votre solde.")
    return retrait
