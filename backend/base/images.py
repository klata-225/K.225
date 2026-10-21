"""
Photos téléversées (pièces d'identité, pièces trouvées, photos de dépôt).

- Taille : refus au-delà de MAX_UPLOAD_IMAGE_MB (poids) et de
  MAX_UPLOAD_IMAGE_MPX millions de pixels (une petite image très compressée
  peut occuper des centaines de Mo une fois décodée).
- Métadonnées : chaque nouvelle photo est réencodée avant d'être stockée, sans
  ses métadonnées EXIF (position GPS, appareil, date). L'orientation EXIF est
  appliquée aux pixels avant d'être retirée : la photo reste à l'endroit.

Le réencodage est branché sur pre_save pour tous les modèles (base/apps.py) :
API, administration et code métier passent tous par là.
"""
import logging
from io import BytesIO

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import models
from PIL import Image, ImageOps

logger = logging.getLogger('klata.images')

# Formats gardés tels quels ; les autres sont convertis en JPEG
FORMATS_GARDES = {'JPEG', 'PNG', 'WEBP'}


def message_trop_grande():
    return (f"L'image est trop grande (plus de {settings.MAX_UPLOAD_IMAGE_MPX} millions de pixels). "
            f"Envoyez une photo de taille normale.")


def verifier_pixels(fichier):
    """Lit seulement l'en-tête de l'image et refuse une image trop grande. Ne lit pas le fichier en entier."""
    position = fichier.tell() if hasattr(fichier, 'tell') else None
    try:
        fichier.seek(0)
        with Image.open(fichier) as image:
            largeur, hauteur = image.size
    except Image.DecompressionBombError:
        raise ValidationError(message_trop_grande())
    except Exception:
        # Fichier illisible : le champ image de DRF ou de Django le refuse avec son propre message
        return
    finally:
        if position is not None:
            fichier.seek(position)
    if largeur * hauteur > settings.MAX_UPLOAD_IMAGE_MPX * 1_000_000:
        raise ValidationError(message_trop_grande())


def reencoder(contenu):
    """Octets d'une image -> (octets réencodés sans métadonnées, format). Applique l'orientation EXIF."""
    with Image.open(BytesIO(contenu)) as source:
        format_source = (source.format or '').upper()
        if source.size[0] * source.size[1] > settings.MAX_UPLOAD_IMAGE_MPX * 1_000_000:
            raise ValidationError(message_trop_grande())
        image = ImageOps.exif_transpose(source)
        image.load()
    format_cible = format_source if format_source in FORMATS_GARDES else 'JPEG'
    if format_cible == 'JPEG' and image.mode not in ('RGB', 'L'):
        image = image.convert('RGB')
    elif image.mode not in ('RGB', 'RGBA', 'L', 'LA'):
        image = image.convert('RGBA')
    # Image neuve : seuls les pixels sont recopiés (ni EXIF, ni XMP, ni profil, ni commentaire)
    propre = Image.new(image.mode, image.size)
    propre.paste(image)
    tampon = BytesIO()
    options = {'quality': 90} if format_cible in ('JPEG', 'WEBP') else {}
    propre.save(tampon, format=format_cible, **options)
    return tampon.getvalue(), format_cible


def nettoyer_images(sender, instance, **kwargs):
    """pre_save : réencode les nouvelles images (pas celles déjà stockées) de l'instance."""
    for champ in instance._meta.get_fields():
        if not isinstance(champ, models.ImageField):
            continue
        fichier = getattr(instance, champ.attname)
        if not fichier or getattr(fichier, '_committed', True):
            continue
        fichier.seek(0)
        contenu = fichier.read()
        try:
            propre, format_cible = reencoder(contenu)
        except ValidationError:
            raise
        except Exception:
            # Pillow ne sait pas réécrire ce format : on refuse plutôt que de garder les métadonnées
            logger.warning("Image illisible au réencodage (champ %s).", champ.name)
            raise ValidationError({champ.name: ["Image illisible : envoyez une photo JPEG ou PNG."]})
        nom = fichier.name or 'image'
        if format_cible == 'JPEG' and not nom.lower().endswith(('.jpg', '.jpeg')):
            nom = nom.rsplit('.', 1)[0] + '.jpg'
        fichier.file = ContentFile(propre, name=nom)
        fichier.name = nom
