"""
Santé du service, pour la surveillance (sonde externe, équilibreur de charge) :

    GET /api/v1/sante/  ->  200 {"statut": "ok", ...} ou 503 {"statut": "degrade", ...}

Publique et sans donnée personnelle : la base répond-elle, et les tâches de
fond (SMS, délais, purge) tournent-elles encore ?
"""
from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from base.throttles import LecturePubliqueThrottle

PROCESSUS_TACHES = 'lancer_taches'


def battre(nom=PROCESSUS_TACHES):
    """Enregistre un passage du processus de fond (appelé à chaque tour)."""
    from base.models import Battement
    Battement.objects.update_or_create(nom=nom, defaults={'derniere_execution': timezone.now()})


def etat_sante():
    from base.models import Battement
    try:
        with connection.cursor() as curseur:
            curseur.execute('SELECT 1')
            curseur.fetchone()
        base = True
    except Exception:
        base = False

    derniere = None
    if base:
        try:
            derniere = Battement.objects.filter(nom=PROCESSUS_TACHES).values_list(
                'derniere_execution', flat=True).first()
        except Exception:
            base = False
    limite = timezone.now() - timedelta(minutes=settings.SANTE_TACHES_RETARD_MINUTES)
    en_retard = derniere is None or derniere < limite
    return {
        'statut': 'ok' if base and not en_retard else 'degrade',
        'base': base,
        'taches': {
            'derniere_execution': derniere.isoformat() if derniere else None,
            'en_retard': en_retard,
        },
    }


class SanteView(APIView):
    """État du service : 200 si tout va bien, 503 si la base ou les tâches de fond sont en défaut."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    # Limite large et séparée : une sonde interroge souvent
    throttle_classes = [LecturePubliqueThrottle]

    def get(self, request):
        etat = etat_sante()
        code = status.HTTP_200_OK if etat['statut'] == 'ok' else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(etat, status=code)
