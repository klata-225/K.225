"""
Fabriques de données de test.
"""
import itertools
from datetime import date

from compte.models import Compte
from document.models import DeclarationDecouverte, DeclarationPerte, TypeDocument

_numeros = itertools.count(1)


def creer_compte(**extra):
    telephone = extra.pop('telephone', f"+22507{next(_numeros):08d}")
    return Compte.objects.create_user(telephone=telephone, **extra)


def type_cni():
<<<<<<< Updated upstream
    """Le type CNI est créé par les migrations de données (grille en vigueur : 3 000 FCFA)."""
=======
    """Le type CNI est créé par les migrations de données (3 000 = 2 500 + 300 + 200)."""
>>>>>>> Stashed changes
    return TypeDocument.objects.get(nom='CNI')


def creer_perte(perdant, type_document=None, **champs):
    valeurs = {
        'nom_proprietaire': 'KOUASSI AYA MARIE',
        'numero_document': 'CI-998877',
        'date_perte': date(2026, 9, 1),
        'lieu_perte': 'Plateau',
        # Déclaration faite par un compte : numéro vérifié
        'numero_verifie': perdant is not None,
    }
    valeurs.update(champs)
    return DeclarationPerte.objects.create(
        perdant=perdant, type_document=type_document or type_cni(), **valeurs
    )


def creer_decouverte(inventeur, type_document=None, **champs):
    valeurs = {
        'nom_sur_document': 'KOUASSI AYA MARIE',
        'numero_document': 'CI-998877',
        'date_decouverte': date(2026, 9, 2),
        'lieu_decouverte': 'Cocody',
        # Frais d'annonce payés : la pièce est publiée
        'frais_payes': True,
    }
    valeurs.update(champs)
    return DeclarationDecouverte.objects.create(
        inventeur=inventeur, type_document=type_document or type_cni(), **valeurs
    )
