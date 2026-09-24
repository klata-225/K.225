"""
Détection des correspondances entre déclarations de perte et de découverte.

Le moteur ne crée pas de dossier : il prévient le propriétaire qu'une pièce
correspondant à sa déclaration a été trouvée, pour qu'il la réclame. C'est
ensuite la personne qui a trouvé la pièce qui accorde l'accès.

Règles (même type de document, déclarants différents) :
- les deux numéros sont renseignés : ils doivent être identiques
  (score 100 si les noms concordent aussi, 90 sinon) ;
- un numéro manque : le nom complet doit être identique, quel que soit
  l'ordre des mots, et comporter au moins deux mots (score 70).
Un nom partiel ('KONE' contre 'KONE AMADOU') ne suffit jamais.
"""
import logging

from django.db.models import Q

from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte

logger = logging.getLogger('klata.matching')

SCORE_NUMERO_ET_NOM = 100
SCORE_NUMERO = 90
SCORE_NOM = 70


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


def _correspond(a_numero, a_nom, b):
    return calculer_score(a_numero, a_nom, b.numero_normalise, b.nom_normalise) > 0


def decouvertes_correspondantes(perte):
    """Pièces trouvées, encore disponibles, qui correspondent à cette perte."""
    if not (perte.numero_normalise or perte.nom_normalise):
        return []
    candidats = (
        DeclarationDecouverte.objects
        .filter(type_document=perte.type_document, statut='en_attente', active=True)
        .filter(_filtre_candidats(perte.numero_normalise, perte.nom_normalise))
        .order_by('created_at')
    )
    if perte.perdant_id:
        candidats = candidats.exclude(inventeur_id=perte.perdant_id)
    return [d for d in candidats if _correspond(perte.numero_normalise, perte.nom_normalise, d)]


def pertes_correspondantes(decouverte):
    """Déclarations de perte en recherche qui correspondent à cette pièce trouvée."""
    if not (decouverte.numero_normalise or decouverte.nom_normalise):
        return []
    candidats = (
        DeclarationPerte.objects
        .filter(type_document=decouverte.type_document, statut='en_recherche', active=True)
        .filter(_filtre_candidats(decouverte.numero_normalise, decouverte.nom_normalise))
        .exclude(perdant_id=decouverte.inventeur_id)
        .order_by('created_at')
    )
    return [p for p in candidats if _correspond(decouverte.numero_normalise, decouverte.nom_normalise, p)]


def signaler(perte, decouverte):
    """
    Prévient le propriétaire, une seule fois par pièce : notification s'il a
    un compte, SMS au numéro de contact sinon.
    """
    from notification.services import alerter_contact, notifier

    if perte.decouvertes_signalees.filter(pk=decouverte.pk).exists():
        return False
    perte.decouvertes_signalees.add(decouverte)

    titre = "Votre pièce a peut-être été retrouvée"
    message = (
        f"Une {decouverte.type_document} correspondant à votre déclaration a été trouvée. "
        f"Connectez-vous à KLATA avec votre numéro pour la réclamer."
    )
    if perte.perdant_id:
        notifier(perte.perdant, 'MATCH', titre, message)
    elif perte.telephone_contact:
        alerter_contact(perte.telephone_contact, titre, message)
    logger.info("Correspondance signalée : perte %s, découverte %s.", perte.pk, decouverte.pk)
    return True


def rapprocher_perte(perte_id):
    perte = DeclarationPerte.objects.filter(pk=perte_id, statut='en_recherche', active=True).first()
    if perte is None:
        return 0
    return sum(signaler(perte, d) for d in decouvertes_correspondantes(perte))


def rapprocher_decouverte(decouverte_id):
    decouverte = DeclarationDecouverte.objects.filter(pk=decouverte_id, statut='en_attente', active=True).first()
    if decouverte is None:
        return 0
    return sum(signaler(p, decouverte) for p in pertes_correspondantes(decouverte))
