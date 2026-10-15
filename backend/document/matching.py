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
Pays de délivrance (passeports surtout) : renseigné des deux côtés et
différent, ce n'est pas la même pièce, quel que soit le score.
"""
import logging

from django.conf import settings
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


def pays_compatibles(pays_a, pays_b):
    """Codes ISO des pays de délivrance : seuls deux pays renseignés et différents s'excluent."""
    return not (pays_a and pays_b and pays_a != pays_b)


def filtre_pays(pays):
    """Filtre des candidats compatibles avec ce pays de délivrance (aucun filtre s'il est vide)."""
    if not pays:
        return Q()
    return Q(pays_delivrance__isnull=True) | Q(pays_delivrance=pays)


def _filtre_candidats(numero, nom):
    filtre = Q()
    if numero:
        filtre |= Q(numero_normalise=numero)
    if nom:
        filtre |= Q(nom_normalise=nom)
    return filtre


def _correspond(a_numero, a_nom, b):
    return calculer_score(a_numero, a_nom, b.numero_normalise, b.nom_normalise) > 0


def decouvertes_publiees():
    """Pièces trouvées réclamables : disponibles et, si exigé, frais d'annonce payés."""
    queryset = DeclarationDecouverte.objects.filter(statut='en_attente', active=True)
    if settings.FRAIS_DECLARATION_OBLIGATOIRES:
        queryset = queryset.filter(frais_payes=True)
    return queryset


def decouvertes_correspondantes(perte):
    """Pièces trouvées, encore disponibles, qui correspondent à cette perte."""
    if not (perte.numero_normalise or perte.nom_normalise):
        return []
    candidats = (
        decouvertes_publiees()
        .filter(type_document=perte.type_document)
        .filter(_filtre_candidats(perte.numero_normalise, perte.nom_normalise))
        .filter(filtre_pays(perte.pays_delivrance_id))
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
        .filter(type_document=decouverte.type_document, statut='en_recherche', active=True, numero_verifie=True)
        .filter(_filtre_candidats(decouverte.numero_normalise, decouverte.nom_normalise))
        .filter(filtre_pays(decouverte.pays_delivrance_id))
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
    perte = DeclarationPerte.objects.filter(
        pk=perte_id, statut='en_recherche', active=True, numero_verifie=True,
    ).first()
    if perte is None:
        return 0
    return sum(signaler(perte, d) for d in decouvertes_correspondantes(perte))


def rapprocher_decouverte(decouverte_id):
    decouverte = decouvertes_publiees().filter(pk=decouverte_id).first()
    if decouverte is None:
        return 0
    return sum(signaler(p, decouverte) for p in pertes_correspondantes(decouverte))


def nom_approchant(recherche, nom_piece):
    """
    Noms proches malgré une petite faute ou un ordre différent des mots
    (« KOUAME KONAN YAO » / « KONAN KOUAMEE YAO »). Les deux noms sont déjà
    normalisés (majuscules, sans accents).
    """
    from difflib import SequenceMatcher

    mots_a, mots_b = sorted(recherche.split()), sorted(nom_piece.split())
    if not mots_a or not mots_b or abs(len(mots_a) - len(mots_b)) > 1:
        return False
    ratio = SequenceMatcher(None, ' '.join(mots_a), ' '.join(mots_b)).ratio()
    return ratio >= settings.RECHERCHE_SEUIL_APPROCHANT

