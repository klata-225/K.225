"""
Pack multi-documents.

Règle : au moins PACK_MIN_DOCUMENTS pièces d'un même propriétaire, trouvées par
une même personne (cas du portefeuille ou du sac perdu), accès accordé et pas
encore payées. Le propriétaire paie une seule fois PACK_PRIX, dont les montants
fixes PACK_PART_POLICE pour la police et PACK_COMMISSION_KLATA pour KLATA ;
l'inventeur reçoit le reste. Des pièces trouvées par des personnes différentes
restent au tarif unitaire.

Le pack n'est proposé que s'il coûte moins cher que les tarifs unitaires
(pourboires exclus de la comparaison). Un pourboire déjà ajouté à un dossier
reste dû en entier à l'inventeur : il s'ajoute au prix du pack et à la part
de l'inventeur de ce dossier, sans toucher aux parts de la police et de KLATA.
"""
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction as db_transaction

from transaction.models import Lot, Transaction


class ErreurPack(Exception):
    pass


def tarif_pack():
    """
    Grille du pack en FCFA : prix, part de l'inventeur, de la police, part nette
    de KLATA et part brute de KLATA (police + net, avant reversement).
    """
    prix, police = int(settings.PACK_PRIX), int(settings.PACK_PART_POLICE)
    commission = int(settings.PACK_COMMISSION_KLATA)
    if min(prix, police, commission) < 0 or police + commission > prix:
        raise ImproperlyConfigured("PACK_PART_POLICE + PACK_COMMISSION_KLATA ne peuvent pas dépasser PACK_PRIX.")
    return {
        'montant_recompense': prix,
        'montant_inventeur': prix - police - commission,
        'part_police': police,
        'commission_klata': commission,
        'part_klata_brute': police + commission,
    }


def tarif_unitaire(dossier):
    """Récompense unitaire du dossier hors pourboire (FCFA entiers)."""
    return int(dossier.montant_recompense - dossier.pourboire)


def pack_avantageux(dossiers):
    """Le pack ne vaut que s'il fait baisser le prix, pourboires mis à part."""
    return sum(tarif_unitaire(d) for d in dossiers) > int(settings.PACK_PRIX)


def _proportionnel(total, poids):
    """
    Répartit l'entier `total` au prorata des entiers `poids` : arrondis cumulés
    (au plus proche), donc la somme fait exactement `total` et, si `total`
    ne dépasse pas la somme des poids, chaque part reste entre 0 et son poids.
    """
    somme = sum(poids)
    if not somme:
        return [0] * len(poids)
    parts, cumul, precedent = [], 0, 0
    for poids_dossier in poids:
        cumul += poids_dossier
        courant = (2 * total * cumul + somme) // (2 * somme)
        parts.append(courant - precedent)
        precedent = courant
    return parts


def repartir(total, commission, nombre, police=0):
    """
    Répartit un prix entier (FCFA) entre `nombre` dossiers, avec une commission
    KLATA et une part de la police fixes : renvoie une liste de (récompense,
    commission, part de la police, part de l'inventeur) dont les sommes font
    exactement le total et chacune des parts totales, au franc près.
    """
    total, commission, police = int(total), int(commission), int(police)
    if min(total, commission, police) < 0 or commission + police > total:
        raise ErreurPack("La commission et la part de la police ne peuvent pas dépasser le prix du pack.")
    base, reste = divmod(total, nombre)
    recompenses = [base + (1 if i < reste else 0) for i in range(nombre)]
    # Part brute de KLATA (police comprise) puis part de la police à l'intérieur :
    # aucune part ne peut dépasser la récompense de sa pièce.
    brutes = _proportionnel(commission + police, recompenses)
    polices = _proportionnel(police, brutes)
    return [
        (Decimal(r), Decimal(b - p), Decimal(p), Decimal(r - b))
        for r, b, p in zip(recompenses, brutes, polices)
    ]


def creer_lot(perdant, dossiers_ids):
    """
    Regroupe les dossiers en pack et leur applique le prix du pack, plus leurs
    pourboires. Les tarifs unitaires d'origine (pourboire compris) sont gardés
    pour être rétablis si le pack est dissous.
    """
    ids = sorted(set(int(i) for i in dossiers_ids))
    if len(ids) < settings.PACK_MIN_DOCUMENTS:
        raise ErreurPack(f"Le pack s'applique à partir de {settings.PACK_MIN_DOCUMENTS} pièces.")
    with db_transaction.atomic():
        # Les dossiers d'autrui sont « introuvables », comme ceux qui n'existent pas :
        # la réponse ne révèle pas qu'un identifiant existe chez quelqu'un d'autre.
        dossiers = list(
            Transaction.objects.select_for_update().filter(pk__in=ids, perdant=perdant).order_by('pk')
        )
        if len(dossiers) != len(ids):
            raise ErreurPack("Dossier introuvable.")
        for dossier in dossiers:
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
        if not pack_avantageux(dossiers):
            raise ErreurPack("Le pack ne vous fait rien économiser sur ces pièces : payez-les à l'unité.")

        tarif = tarif_pack()
        # Le pourboire de chaque dossier s'ajoute à sa récompense et à la part de l'inventeur
        repartition = [
            (recompense + dossier.pourboire, commission, police, part + dossier.pourboire)
            for dossier, (recompense, commission, police, part) in zip(dossiers, repartir(
                tarif['montant_recompense'], tarif['commission_klata'], len(dossiers), tarif['part_police']))
        ]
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
