"""
Fichiers envoyés (pièces d'identité, pièces trouvées, photos de dépôt, aperçus
floutés) : jamais servis publiquement.

Ils sont écrits dans MEDIA_ROOT, un dossier qu'aucun serveur web ne publie (pas
de /media/). L'API ne donne que des liens signés de courte durée :

    https://<hôte>/api/v1/fichiers/<jeton>/

Le jeton (django.core.signing, sel propre aux fichiers) contient le chemin du
fichier dans le stockage et sa date d'expiration (FICHIERS_LIEN_DUREE_SECONDES).
Il est signé, pas chiffré : il ne contient rien de plus que ce chemin, fait d'un
nom aléatoire (base/utils.py) ou, pour un aperçu, d'une empreinte HMAC.

Le contrôle d'accès reste dans les sérialiseurs : un lien n'est signé que pour un
fichier que la personne a le droit de voir (lien_prive). La vue qui sert le
fichier (api/fichiers.py) n'exige pas de connexion : une balise <img> ne peut pas
envoyer l'en-tête Authorization, et le jeton suffit, comme une clé de courte
durée. Le jeton n'est pas lié au compte destinataire : la vue ne pourrait pas le
vérifier sans connexion, et l'identifiant du compte apparaîtrait dans les
adresses (journaux du serveur web).

Le stockage par défaut (StockagePrive) renvoie lui aussi un lien signé pour
`.url` : l'administration Django et tout code qui lirait `.url` ne fabriquent
jamais d'adresse /media/.
"""
import math
import os
import time

from django.conf import settings
from django.contrib.admin.widgets import AdminFileWidget
from django.core import signing
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.urls import reverse
from django.utils.html import format_html_join
from rest_framework import serializers

SEL = 'klata.fichiers.lien.v1'


def _maintenant():
    return time.time()


def _duree():
    return max(1, int(settings.FICHIERS_LIEN_DUREE_SECONDES))


def signer(nom):
    """
    Jeton signé pour le fichier `nom` du stockage. L'expiration est arrondie à la
    minute (au dixième de la durée si elle est plus courte) : la même photo garde
    la même adresse quelques instants, le navigateur ne la retélécharge pas à
    chaque rafraîchissement. Le lien vaut donc entre la durée moins un pas et la durée.
    """
    duree = _duree()
    pas = max(1, min(60, duree // 10))
    expire = int(_maintenant()) // pas * pas + duree
    return signing.dumps({'f': nom, 'e': expire}, salt=SEL, compress=False)


def lire(jeton):
    """
    (nom, secondes restantes) d'un jeton valide et non expiré, sinon None.
    Aucune distinction entre jeton invalide et expiré.
    """
    try:
        contenu = signing.loads(jeton, salt=SEL)
    except signing.BadSignature:
        return None
    if not isinstance(contenu, dict):
        return None
    nom, expire = contenu.get('f'), contenu.get('e')
    if not isinstance(nom, str) or not nom or not isinstance(expire, int):
        return None
    restant = math.floor(expire - _maintenant())
    if restant <= 0:
        return None
    return nom, restant


def nom_valide(nom):
    """
    Nom relatif sûr dans le stockage : non vide, sans chemin absolu, sans « .. »
    ni caractère nul. Vaut pour tout stockage (disque ou base de données).
    """
    if not isinstance(nom, str) or not nom or '\x00' in nom or os.path.isabs(nom) or nom.startswith(('/', '\\')):
        return False
    return '..' not in nom.replace('\\', '/').split('/')


def chemin_dans_media(nom):
    """
    Chemin absolu du fichier `nom` s'il est bien sous MEDIA_ROOT, sinon None :
    pas de chemin absolu, de « .. », de caractère nul ni de lien qui sortirait
    du dossier.
    """
    if not nom or '\x00' in nom or os.path.isabs(nom) or nom.startswith(('/', '\\')):
        return None
    racine = os.path.realpath(settings.MEDIA_ROOT)
    chemin = os.path.realpath(os.path.join(racine, nom))
    try:
        if os.path.commonpath([racine, chemin]) != racine or chemin == racine:
            return None
    except ValueError:
        # Lecteurs différents (Windows)
        return None
    return chemin


def chemin_lien(nom):
    """Adresse relative du lien signé : /api/v1/fichiers/<jeton>/."""
    return reverse('fichier-prive', kwargs={'jeton': signer(nom)})


def lien_prive(request, fichier):
    """
    Lien signé de courte durée vers `fichier` (champ image ou nom dans le
    stockage), absolu si `request` est connue. None sans fichier.

    À n'appeler que pour un fichier que l'utilisateur de `request` a le droit de
    voir : le lien donne le fichier à quiconque le détient jusqu'à son expiration.
    """
    nom = getattr(fichier, 'name', fichier)
    if not nom:
        return None
    chemin = chemin_lien(nom)
    return request.build_absolute_uri(chemin) if request is not None else chemin


class StockagePrive(FileSystemStorage):
    """Stockage local dans MEDIA_ROOT, dont `.url` est un lien signé, jamais /media/."""

    def url(self, name):
        return chemin_lien(name) if name else None


class FichierPriveField(serializers.ImageField):
    """
    Champ image de DRF dont la lecture renvoie un lien signé (lien_prive) au lieu
    de l'adresse /media/ ; l'envoi (multipart) ne change pas.
    """

    def to_representation(self, value):
        return lien_prive(self.context.get('request'), value) if value else None


class FichiersPrivesMixin:
    """
    Pour un ModelSerializer : chaque champ image du modèle devient un
    FichierPriveField (mêmes options, mêmes validateurs). Aucune adresse /media/.
    """
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.ImageField: FichierPriveField,
        models.FileField: FichierPriveField,
    }


class FichierPriveWidget(AdminFileWidget):
    """
    Champ image de l'administration : le lien « Actuellement » pointe vers un
    lien signé. Le stockage le fait déjà ; ce widget le garantit même si un autre
    stockage était configuré.
    """

    class _Valeur:
        def __init__(self, fichier):
            self.name = fichier.name
            self.url = chemin_lien(fichier.name)

        def __str__(self):
            return self.name

    def get_context(self, name, value, attrs):
        contexte = super().get_context(name, value, attrs)
        if self.is_initial(value):
            contexte['widget']['value'] = self._Valeur(value)
        return contexte


def vignettes_admin(*fichiers):
    """
    Photos affichées dans l'administration (validation des pièces d'identité),
    par lien signé de courte durée : cliquer ouvre la photo en grand.
    """
    presentes = [f for f in fichiers if f]
    if not presentes:
        return "Aucune photo"
    return format_html_join(
        ' ',
        '<a href="{0}" target="_blank" rel="noopener noreferrer">'
        '<img src="{0}" alt="" style="max-width:320px;max-height:240px;border:1px solid #ccc"></a>',
        ((chemin_lien(f.name),) for f in presentes),
    )


class PhotosPriveesAdmin:
    """Pour un ModelAdmin : les champs image affichent un lien signé, jamais /media/."""
    formfield_overrides = {models.ImageField: {'widget': FichierPriveWidget}}
