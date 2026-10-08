"""
Aperçu flouté de la photo d'une pièce trouvée, montré au propriétaire tant
que la récompense n'est pas payée (règle produit : avant paiement, photo et
informations partiellement masquées).

L'aperçu est réduit et flouté : la forme de la carte et la photo d'identité
restent reconnaissables, les petits caractères (numéro, date de naissance)
ne se lisent plus. Il est fabriqué à la première demande puis gardé dans
`apercus/`, sous un nom tiré de l'original par HMAC (clé SECRET_KEY) : on ne
peut retrouver l'URL de l'original à partir de celle de l'aperçu.
"""
import hashlib
import hmac
import logging
from io import BytesIO

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from PIL import Image, ImageFilter, ImageOps

logger = logging.getLogger(__name__)

LARGEUR_MAX = 480
# Rayon du flou rapporté à la largeur de l'aperçu (8 px pour 480 px)
FLOU_PAR_PIXEL = 1 / 60


def nom_apercu(nom_original):
    """Chemin de l'aperçu dans le stockage, non devinable sans SECRET_KEY."""
    empreinte = hmac.new(
        settings.SECRET_KEY.encode(), f"apercu:v1:{nom_original}".encode(), hashlib.sha256,
    ).hexdigest()[:32]
    return f"apercus/{empreinte}.jpg"


def _fabriquer(fichier):
    with fichier.open('rb') as source:
        image = Image.open(source)
        image = ImageOps.exif_transpose(image).convert('RGB')
    if image.width > LARGEUR_MAX:
        image = image.resize((LARGEUR_MAX, max(1, round(image.height * LARGEUR_MAX / image.width))))
    image = image.filter(ImageFilter.GaussianBlur(radius=max(3, image.width * FLOU_PAR_PIXEL)))
    tampon = BytesIO()
    # Image neuve : aucune métadonnée (EXIF, position) de l'original n'est recopiée
    image.save(tampon, format='JPEG', quality=70)
    return tampon.getvalue()


def apercu(fichier):
    """
    Nom de l'aperçu flouté de `fichier` (champ image), fabriqué au besoin.
    None si pas d'image ou si l'original est illisible : jamais l'original.
    """
    if not fichier:
        return None
    nom = nom_apercu(fichier.name)
    if default_storage.exists(nom):
        return nom
    try:
        contenu = _fabriquer(fichier)
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        # Pas le nom du fichier dans le journal : c'est l'adresse de la photo
        logger.warning("Aperçu flouté impossible : %s", type(exc).__name__)
        return None
    # Deux demandes simultanées : la seconde obtient un nom suffixé, sans conséquence
    return default_storage.save(nom, ContentFile(contenu))


def supprimer_apercu(fichier):
    """Efface l'aperçu d'une photo (purge des données personnelles)."""
    if fichier:
        nom = nom_apercu(fichier.name)
        if default_storage.exists(nom):
            default_storage.delete(nom)
