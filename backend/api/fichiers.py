"""
Fichiers envoyés, servis uniquement par lien signé (voir base/fichiers.py) :

    GET /api/v1/fichiers/<jeton>/

Pas de connexion exigée : le jeton signé, de courte durée, tient lieu
d'autorisation (une balise <img> n'envoie pas l'en-tête Authorization). Le droit
de voir le fichier a été vérifié quand le lien a été signé, par le sérialiseur.

Jeton invalide, modifié, expiré, chemin hors de MEDIA_ROOT ou fichier absent :
toujours la même réponse 404, pour ne rien laisser deviner.

En production, FICHIERS_X_ACCEL_PREFIX (ex. /fichiers-prives/) fait servir le
fichier par nginx (emplacement `internal`) : Django ne fait que vérifier le jeton.
"""
import mimetypes
import os
from urllib.parse import quote

from django.conf import settings
from django.core.files.storage import FileSystemStorage, default_storage
from django.http import FileResponse, Http404, HttpResponse
from rest_framework import permissions
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from base import fichiers

# Les fichiers stockés sont réencodés en JPEG, PNG ou WEBP (base/images.py)
TYPES_IMAGES = {'image/jpeg', 'image/png', 'image/webp'}


class FichiersThrottle(SimpleRateThrottle):
    """Limite par adresse IP, large : un écran affiche plusieurs photos, et beaucoup d'abonnés partagent une adresse."""
    scope = 'fichiers'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class FichierPriveView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [FichiersThrottle]
    swagger_schema = None

    def perform_content_negotiation(self, request, force=False):
        # Une balise <img> peut n'accepter que image/* : jamais de 406, le 404 reste en JSON
        return super().perform_content_negotiation(request, force=True)

    def get(self, request, jeton):
        lu = fichiers.lire(jeton)
        if lu is None:
            raise Http404
        nom, restant = lu
        if not isinstance(default_storage, FileSystemStorage):
            # Stockage sans disque (STOCKAGE_FICHIERS=base) : le fichier est lu dans la base
            if not fichiers.nom_valide(nom):
                raise Http404
            try:
                with default_storage.open(nom) as source:
                    contenu = source.read()
            except FileNotFoundError:
                raise Http404 from None
            reponse = HttpResponse(contenu, content_type=self._type_contenu(nom))
            return self._entetes(reponse, restant)

        chemin = fichiers.chemin_dans_media(nom)
        if chemin is None or not os.path.isfile(chemin):
            raise Http404

        type_contenu = self._type_contenu(chemin)

        prefixe = settings.FICHIERS_X_ACCEL_PREFIX
        if prefixe:
            reponse = HttpResponse(content_type=type_contenu)
            relatif = os.path.relpath(chemin, os.path.realpath(settings.MEDIA_ROOT)).replace(os.sep, '/')
            reponse['X-Accel-Redirect'] = prefixe.rstrip('/') + '/' + quote(relatif)
        else:
            reponse = FileResponse(open(chemin, 'rb'), content_type=type_contenu)
        return self._entetes(reponse, restant)

    @staticmethod
    def _type_contenu(nom):
        type_contenu = mimetypes.guess_type(nom)[0]
        return type_contenu if type_contenu in TYPES_IMAGES else 'application/octet-stream'

    @staticmethod
    def _entetes(reponse, restant):
        reponse['Content-Disposition'] = 'inline'
        reponse['Cache-Control'] = f'private, max-age={restant}'
        reponse['X-Content-Type-Options'] = 'nosniff'
        reponse['Referrer-Policy'] = 'no-referrer'
        return reponse
