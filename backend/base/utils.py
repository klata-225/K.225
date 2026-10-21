import math
import os
import re
import secrets
import unicodedata
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator


valider_telephone_ci = RegexValidator(
    regex=r'^\+225\d{10}$',
    message="Le numéro doit être au format +225 suivi de 10 chiffres.",
)


def normaliser_telephone(valeur):
    """'+225 07 00 00 00 01' -> '+2250700000001'."""
    if not valeur:
        return valeur
    return ''.join(valeur.split()).replace('-', '').replace('.', '')


def normaliser_texte(texte):
    """
    Met en majuscules, retire les accents et la ponctuation,
    et réduit les espaces multiples. 'Kouassi  Aya-Marie' -> 'KOUASSI AYA MARIE'.
    """
    if not texte:
        return ''
    texte = unicodedata.normalize('NFD', texte).encode('ascii', 'ignore').decode('ascii')
    texte = re.sub(r'[^A-Za-z0-9]+', ' ', texte)
    return ' '.join(texte.upper().split())


def empreinte_numero(numero):
    """Empreinte à clé du numéro normalisé : sert au rapprochement sans garder le numéro en clair."""
    from base.chiffrement import empreinte
    return empreinte(normaliser_numero(numero))


def normaliser_numero(numero):
    """Numéro de document sans espaces ni séparateurs : 'CI 998-877' -> 'CI998877'."""
    if not numero:
        return ''
    return re.sub(r'[^A-Za-z0-9]', '', numero).upper()


def normaliser_nom(nom):
    """
    Nom comparable quel que soit l'ordre des mots :
    'Aya Marie Kouassi' et 'KOUASSI AYA MARIE' -> 'AYA KOUASSI MARIE'.
    """
    return ' '.join(sorted(normaliser_texte(nom).split()))


def distance_km(lat1, lon1, lat2, lon2):
    """Distance à vol d'oiseau en kilomètres, ou None si une position manque."""
    if None in (lat1, lon1, lat2, lon2):
        return None
    lat1, lon1, lat2, lon2 = (math.radians(float(v)) for v in (lat1, lon1, lat2, lon2))
    a = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(a))


def generer_code_numerique(longueur=6):
    return ''.join(secrets.choice('0123456789') for _ in range(longueur))


def _nom_aleatoire(dossier, filename):
    """
    Stocke le fichier sous un nom aléatoire pour que les URL des pièces
    d'identité ne soient pas devinables.
    """
    extension = os.path.splitext(filename)[1].lower()[:10]
    return f"{dossier}/{uuid.uuid4().hex}{extension}"


def upload_pieces_identite(instance, filename):
    return _nom_aleatoire('pieces_identite', filename)


def upload_documents_trouves(instance, filename):
    return _nom_aleatoire('documents_trouves', filename)


def upload_photos_depot(instance, filename):
    return _nom_aleatoire('photos_depot', filename)


def valider_taille_image(fichier):
    """Poids (MAX_UPLOAD_IMAGE_MB) et nombre de pixels (MAX_UPLOAD_IMAGE_MPX) d'une image téléversée."""
    limite = settings.MAX_UPLOAD_IMAGE_MB * 1024 * 1024
    if fichier.size > limite:
        raise ValidationError(f"L'image ne doit pas dépasser {settings.MAX_UPLOAD_IMAGE_MB} Mo.")
    if not getattr(fichier, '_committed', False):
        # Nouvelle image seulement : une image déjà stockée a été contrôlée à son arrivée
        from base.images import verifier_pixels
        verifier_pixels(fichier)
