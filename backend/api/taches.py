"""
Déclencheur des tâches de fond, pour un hébergement sans processus permanent
(Vercel, offre gratuite) :

    POST /api/v1/taches/   avec   Authorization: Bearer <TACHES_SECRET>

Un planificateur externe (.github/workflows/taches.yml) l'appelle toutes les
10 à 15 minutes ; chaque appel fait un passage complet (passage_planifie).
Sans TACHES_SECRET, l'adresse n'existe pas (404). Mauvais secret : 403.
Deux appels simultanés ne font jamais deux passages en même temps (409).
"""
import hmac
import logging

from django.conf import settings
from django.core.cache import cache
from django.http import Http404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from base.management.commands.lancer_taches import passage_planifie

logger = logging.getLogger('klata.taches')

VERROU = 'klata:taches:verrou'
# Un passage ne dépasse jamais la durée maximale d'une fonction Vercel (300 s)
VERROU_SECONDES = 290


class TachesView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    swagger_schema = None

    def post(self, request):
        secret = settings.TACHES_SECRET
        if not secret:
            raise Http404
        fourni = request.headers.get('Authorization', '')
        if not hmac.compare_digest(fourni.encode(), f'Bearer {secret}'.encode()):
            return Response({'erreur': "Accès refusé."}, status=status.HTTP_403_FORBIDDEN)
        if not cache.add(VERROU, 1, timeout=VERROU_SECONDES):
            return Response({'statut': 'deja_en_cours'}, status=status.HTTP_409_CONFLICT)
        try:
            resultat = passage_planifie()
        except Exception:
            logger.exception("Erreur pendant le passage planifié des tâches de fond.")
            return Response({'statut': 'erreur'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        finally:
            cache.delete(VERROU)
        return Response({'statut': 'ok', 'resultat': resultat})
