"""
Pack multi-documents.

Règle : au moins PACK_MIN_DOCUMENTS pièces d'un même propriétaire, trouvées par
une même personne (cas du portefeuille ou du sac perdu), accès accordé et pas
encore payées. Le propriétaire paie une seule fois PACK_PRIX, dont
PACK_COMMISSION_TAUX pour KLATA et PACK_PART_POLICE_TAUX pour la police. Des
pièces trouvées par des personnes différentes restent au tarif unitaire.
"""
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction as db_transaction

from transaction.models import Lot, Transaction


class ErreurPack(Exception):
    pass


def _parts(recompenses, total, taux):
    """Part de chaque dossier à ce taux, la somme faisant exactement la part du total."""
    arrondi = lambda montant: (montant * Decimal(taux)).quantize(Decimal('1'), rounding=ROUND_HALF_UP)  # noqa: E731
    parts = [arrondi(r) for r in recompenses]
    parts[-1] += arrondi(total) - sum(parts)
    return parts


def repartir(total, taux, nombre, taux_police='0'):
    """
    Répartit un prix entier (FCFA) entre `nombre` dossiers : renvoie une liste
    de (récompense, commission, part de la police, part de l'inventeur) dont
    les sommes font exactement le total et chacune des parts totales.
    """
    total = Decimal(total)
    base, reste = divmod(int(total), nombre)
    recompenses = [Decimal(base + (1 if i < reste else 0)) for i in range(nombre)]
    commissions = _parts(recompenses, total, taux)
    polices = _parts(recompenses, total, taux_police)
    return [(r, c, p, r - c - p) for r, c, p in zip(recompenses, commissions, polices)]


def creer_lot(perdant, dossiers_ids):
    """Regroupe les dossiers en pack et leur applique le prix du pack."""
    ids = sorted(set(int(i) for i in dossiers_ids))
    if len(ids) < settings.PACK_MIN_DOCUMENTS:
        raise ErreurPack(f"Le pack s'applique à partir de {settings.PACK_MIN_DOCUMENTS} pièces.")
    with db_transaction.atomic():
        dossiers = list(Transaction.objects.select_for_update().filter(pk__in=ids).order_by('pk'))
        if len(dossiers) != len(ids):
            raise ErreurPack("Dossier introuvable.")
        for dossier in dossiers:
            if dossier.perdant_id != perdant.pk:
                raise ErreurPack("Ces dossiers ne sont pas tous à vous.")
            if not dossier.active or dossier.statut_acces != 'accorde' or dossier.statut not in ('en_attente', 'echoue'):
                raise ErreurPack("Chaque pièce doit avoir un accès accordé et ne pas être déjà payée.")
            if dossier.lot_id and dossier.lot.statut != 'dissous':
                raise ErreurPack("Une de ces pièces est déjà dans un pack.")
            from transaction.services import _paiement_en_cours
            if _paiement_en_cours(dossier):
                raise ErreurPack("Un paiement est déjà en cours pour une de ces pièces.")
        inventeurs = {d.inventeur_id for d in dossiers}
        if len(inventeurs) != 1:
            raise ErreurPack("Le pack s'applique aux pièces trouvées par une même personne.")

        repartition = repartir(settings.PACK_PRIX, settings.PACK_COMMISSION_TAUX, len(dossiers),
                               settings.PACK_PART_POLICE_TAUX)
        lot = Lot.objects.create(
            perdant=perdant,
            inventeur_id=inventeurs.pop(),
            montant_recompense=sum(r for r, _, _, _ in repartition),
            commission_klata=sum(c for _, c, _, _ in repartition),
            part_police=sum(p for _, _, p, _ in repartition),
            montant_inventeur=sum(i for _, _, _, i in repartition),
            montants_unitaires={
                str(d.pk): [str(d.montant_recompense), str(d.commission_klata), str(d.montant_inventeur),
                            str(d.part_police)]
                for d in dossiers
            },
        )
        for dossier, (recompense, commission, police, part) in zip(dossiers, repartition):
            dossier.lot = lot
            dossier.montant_recompense = recompense
            dossier.commission_klata = commission
            dossier.montant_inventeur = part
            dossier.part_police = police
            dossier.save(update_fields=['lot', 'montant_recompense', 'commission_klata', 'montant_inventeur',
                                        'part_police', 'updated_at'])
    return lot


def dissoudre_lot(lot):
    """Le pack disparaît avant paiement : chaque pièce retrouve son tarif unitaire."""
    with db_transaction.atomic():
        lot = Lot.objects.select_for_update().get(pk=lot.pk)
        if lot.statut != 'en_attente':
            raise ErreurPack("Ce pack ne peut plus être défait.")
        for dossier in Transaction.objects.select_for_update().filter(lot=lot):
            # Les packs créés avant la part de la police n'ont que trois montants
            montants = lot.montants_unitaires.get(str(dossier.pk)) or [None] * 3
            recompense, commission, part, police = (list(montants) + ['0'])[:4]
            if recompense is not None and dossier.statut in ('en_attente', 'echoue'):
                dossier.montant_recompense = Decimal(recompense)
                dossier.commission_klata = Decimal(commission)
                dossier.montant_inventeur = Decimal(part)
                dossier.part_police = Decimal(police)
            dossier.lot = None
            dossier.save(update_fields=['lot', 'montant_recompense', 'commission_klata', 'montant_inventeur',
                                        'part_police', 'updated_at'])
        lot.statut = 'dissous'
        lot.save(update_fields=['statut', 'updated_at'])
    return lot


def lot_en_attente(dossier):
    """Pack non payé auquel appartient ce dossier, ou None."""
    if dossier.lot_id and dossier.lot.statut == 'en_attente':
        return dossier.lot
    return None
