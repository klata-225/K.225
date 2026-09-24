"""
Moteur de rapprochement entre déclarations de perte et de découverte.

Règles (même type de document, déclarants différents) :
- les deux numéros sont renseignés : ils doivent être identiques
  (score 100 si les noms concordent aussi, 90 sinon) ;
- un numéro manque : le nom complet doit être identique, quel que soit
  l'ordre des mots, et comporter au moins deux mots (score 70).
Un nom partiel ('KONE' contre 'KONE AMADOU') ne suffit jamais.
"""
import logging

from django.db import transaction as db_transaction
from django.db.models import Q

from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte

logger = logging.getLogger('klata.matching')

SCORE_NUMERO_ET_NOM = 100
SCORE_NUMERO = 90
SCORE_NOM = 70


class MatchAbandonne(Exception):
    """Une des deux déclarations a changé de statut entre-temps."""


def calculer_score(numero_a, nom_a, numero_b, nom_b):
    if numero_a and numero_b:
        if numero_a != numero_b:
            return 0
        return SCORE_NUMERO_ET_NOM if nom_a and nom_a == nom_b else SCORE_NUMERO
    if nom_a and nom_a == nom_b and len(nom_a.split()) >= 2:
        return SCORE_NOM
    return 0


def _filtre_candidats(numero, nom):
    filtre = Q()
    if numero:
        filtre |= Q(numero_normalise=numero)
    if nom:
        filtre |= Q(nom_normalise=nom)
    return filtre


def _meilleur_candidat(candidats, numero, nom):
    meilleur, meilleur_score = None, 0
    for candidat in candidats:
        score = calculer_score(numero, nom, candidat.numero_normalise, candidat.nom_normalise)
        if score > meilleur_score:
            meilleur, meilleur_score = candidat, score
    return meilleur, meilleur_score


def rapprocher_perte(perte_id):
    perte = DeclarationPerte.objects.filter(pk=perte_id, statut='en_recherche', active=True).first()
    if perte is None or not (perte.numero_normalise or perte.nom_normalise):
        return None
    candidats = (
        DeclarationDecouverte.objects
        .filter(type_document=perte.type_document, statut='en_attente', active=True)
        .filter(_filtre_candidats(perte.numero_normalise, perte.nom_normalise))
        .exclude(inventeur=perte.perdant)
        .order_by('created_at')
    )
    decouverte, score = _meilleur_candidat(candidats, perte.numero_normalise, perte.nom_normalise)
    if decouverte is None:
        return None
    return creer_match(perte, decouverte, score)


def rapprocher_decouverte(decouverte_id):
    decouverte = DeclarationDecouverte.objects.filter(pk=decouverte_id, statut='en_attente', active=True).first()
    if decouverte is None or not (decouverte.numero_normalise or decouverte.nom_normalise):
        return None
    candidats = (
        DeclarationPerte.objects
        .filter(type_document=decouverte.type_document, statut='en_recherche', active=True)
        .filter(_filtre_candidats(decouverte.numero_normalise, decouverte.nom_normalise))
        .exclude(perdant=decouverte.inventeur)
        .order_by('created_at')
    )
    perte, score = _meilleur_candidat(candidats, decouverte.numero_normalise, decouverte.nom_normalise)
    if perte is None:
        return None
    return creer_match(perte, decouverte, score)


def creer_match(perte, decouverte, score):
    """
    Lie la perte et la découverte, crée la transaction de séquestre et
    notifie les deux parties. Les statuts sont basculés par une mise à jour
    conditionnelle : si une autre requête a déjà pris l'une des deux
    déclarations, rien n'est créé.
    """
    from notification.services import notifier
    from transaction.models.transaction import Transaction

    try:
        with db_transaction.atomic():
            perte_prise = DeclarationPerte.objects.filter(
                pk=perte.pk, statut='en_recherche', active=True
            ).update(statut='match_trouve')
            decouverte_prise = DeclarationDecouverte.objects.filter(
                pk=decouverte.pk, statut='en_attente', active=True
            ).update(statut='matche')
            if not (perte_prise and decouverte_prise):
                raise MatchAbandonne()

            type_doc = perte.type_document
            sequestre = Transaction.objects.create(
                perdant=perte.perdant,
                inventeur=decouverte.inventeur,
                declaration_perte=perte,
                declaration_decouverte=decouverte,
                montant_recompense=type_doc.montant_recompense,
                commission_klata=type_doc.commission_klata,
                montant_inventeur=type_doc.montant_inventeur,
                score_correspondance=score,
                statut='en_attente',
            )

            notifier(
                perte.perdant,
                'MATCH',
                "Correspondance trouvée",
                f"Une correspondance a été trouvée pour votre {type_doc}. "
                f"Veuillez payer la récompense de {sequestre.montant_recompense} FCFA en séquestre "
                f"pour organiser la récupération sécurisée.",
            )
            notifier(
                decouverte.inventeur,
                'MATCH',
                "Propriétaire localisé",
                f"Le propriétaire du document que vous avez trouvé ({type_doc}) a été identifié. "
                f"Dès qu'il aura payé la récompense en séquestre, vous serez mis en relation.",
            )
    except MatchAbandonne:
        logger.info("Rapprochement abandonné (perte %s, découverte %s) : déjà pris.", perte.pk, decouverte.pk)
        return None

    logger.info("Rapprochement créé : transaction %s (score %s).", sequestre.pk, score)
    return sequestre
