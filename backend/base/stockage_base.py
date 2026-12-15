"""
Stockage des fichiers envoyés dans la base de données (STOCKAGE_FICHIERS=base).

Pour un hébergement sans disque durable (fonctions Vercel) : chaque fichier est
une ligne de FichierStocke. Les photos sont réduites avant l'envoi (environ
300 Ko) et réencodées par base/images.py : la base les garde sans difficulté.

Comme StockagePrive, `.url` renvoie un lien signé de courte durée, jamais une
adresse publique. Pour revenir sur disque (serveur), la commande
`exporter_fichiers` écrit chaque fichier dans MEDIA_ROOT sous le même nom.
"""
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible

from base.fichiers import chemin_lien, nom_valide


@deconstructible
class StockageBase(Storage):

    def _modele(self):
        from base.models import FichierStocke
        return FichierStocke

    def _open(self, name, mode='rb'):
        if 'w' in mode or 'a' in mode or '+' in mode:
            raise ValueError("Le stockage en base n'ouvre les fichiers qu'en lecture.")
        ligne = self._modele().objects.filter(nom=name).values_list('contenu', flat=True).first()
        if ligne is None:
            raise FileNotFoundError(name)
        return ContentFile(bytes(ligne), name=name)

    def _save(self, name, content):
        if not nom_valide(name):
            raise ValueError(f"Nom de fichier refusé : {name!r}")
        if hasattr(content, 'seek'):
            content.seek(0)
        donnees = b''.join(content.chunks()) if hasattr(content, 'chunks') else content.read()
        self._modele().objects.create(nom=name, contenu=donnees, taille=len(donnees))
        return name

    def exists(self, name):
        return self._modele().objects.filter(nom=name).exists()

    def delete(self, name):
        if name:
            self._modele().objects.filter(nom=name).delete()

    def size(self, name):
        taille = self._modele().objects.filter(nom=name).values_list('taille', flat=True).first()
        if taille is None:
            raise FileNotFoundError(name)
        return taille

    def url(self, name):
        return chemin_lien(name) if name else None
