"""
Journalisation exploitable en production :
- chaque requête reçoit un identifiant (en-tête X-Request-ID, repris s'il est
  fourni par le proxy) présent dans toutes les lignes de journal ;
- LOG_FORMAT=json produit une ligne JSON par événement, lisible par un outil
  de centralisation (Loki, ELK, Datadog…) ;
- SENTRY_DSN active Sentry si le paquet sentry-sdk est installé.
"""
import contextvars
import json
import logging
import uuid

_requete = contextvars.ContextVar('klata_requete', default='-')


class IdentifiantRequeteMiddleware:
    """Identifiant de requête : journaux, en-tête de réponse et corrélation avec le frontend."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        fourni = request.META.get('HTTP_X_REQUEST_ID', '')
        identifiant = fourni[:64] if fourni.replace('-', '').isalnum() else uuid.uuid4().hex
        jeton = _requete.set(identifiant)
        try:
            response = self.get_response(request)
        finally:
            _requete.reset(jeton)
        response['X-Request-ID'] = identifiant
        return response


class FiltreRequete(logging.Filter):
    def filter(self, record):
        record.request_id = _requete.get()
        return True


class FormatJSON(logging.Formatter):
    def format(self, record):
        ligne = {
            'horodatage': self.formatTime(record, '%Y-%m-%dT%H:%M:%S%z'),
            'niveau': record.levelname,
            'journal': record.name,
            'message': record.getMessage(),
            'requete': getattr(record, 'request_id', '-'),
        }
        if record.exc_info:
            ligne['exception'] = self.formatException(record.exc_info)
        return json.dumps(ligne, ensure_ascii=False)


def activer_sentry(dsn, environnement):
    """Sentry facultatif : sans le paquet ou sans DSN, rien ne change."""
    if not dsn:
        return False
    try:
        import sentry_sdk
        from sentry_sdk.integrations.django import DjangoIntegration
    except ImportError:
        logging.getLogger('klata').warning("SENTRY_DSN défini mais sentry-sdk n'est pas installé.")
        return False
    # send_default_pii=False : ni téléphone ni données personnelles envoyés à Sentry
    sentry_sdk.init(dsn=dsn, environment=environnement, integrations=[DjangoIntegration()],
                    send_default_pii=False, traces_sample_rate=0.0)
    return True
