"""
Processus de fond de KLATA : remplace le cron, sans Redis ni Celery.

    python manage.py lancer_taches            # tourne en continu (service systemd, NSSM sous Windows)
    python manage.py lancer_taches --une-fois # un seul passage (cron, tests)

- chaque minute : envoi des SMS de la file (et relance de ceux en échec), et
  battement de cœur lu par GET /api/v1/sante/ ;
- toutes les 5 minutes : relecture chez Jèko des paiements restés en attente
  (webhook perdu, payeur qui n'est pas revenu sur le site) ;
- toutes les 15 minutes : délais des dossiers (voir verifier_delais_depot) et
  relance des annonces dont les frais ne sont pas payés ;
- une fois par jour : purge des données personnelles des dossiers terminés (purger_donnees)
  et rapprochement des paiements (rapprocher_paiements).
"""
import logging
import time

from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import close_old_connections
from django.utils import timezone

from api.sante import battre
from base.management.commands.purger_donnees import purger
from transaction.rapprochement import rapprocher

from notification.services import traiter_file_sms
from transaction.paiement import verifier_paiements_en_attente
from transaction.services import (
    relancer_frais_impayes, traiter_delais_depot, traiter_pertes_sans_suite, traiter_pieces_oubliees,
    traiter_reponses_acces,
)

logger = logging.getLogger('klata.taches')

INTERVALLE_SMS = 60
INTERVALLE_PAIEMENTS = 5 * 60
INTERVALLE_DELAIS = 15 * 60
INTERVALLE_PURGE = 24 * 60 * 60


def passage_delais():
    relances, liberees = traiter_reponses_acces()
    rappels, remboursements = traiter_delais_depot()
    closes = traiter_pieces_oubliees()
    pertes_averties, pertes_closes = traiter_pertes_sans_suite()
    relances_frais = relancer_frais_impayes()
    return {
        'relances_frais': relances_frais,
        'relances_acces': relances, 'demandes_liberees': liberees, 'rappels_depot': rappels,
        'remboursements': remboursements, 'annonces_closes': closes,
        'pertes_averties': pertes_averties, 'pertes_closes': pertes_closes,
    }


PROCESSUS_PURGE = 'purge_quotidienne'


def purge_due(maintenant=None):
    """La purge quotidienne n'a pas tourné depuis 24 heures (ou jamais)."""
    from base.models import Battement
    maintenant = maintenant or timezone.now()
    derniere = Battement.objects.filter(nom=PROCESSUS_PURGE).values_list('derniere_execution', flat=True).first()
    return derniere is None or maintenant - derniere >= timedelta(seconds=INTERVALLE_PURGE)


def passage_planifie():
    """
    Un passage complet, pour un hébergement sans processus permanent (Vercel) :
    déclenché toutes les 10 à 15 minutes par POST /api/v1/taches/. SMS de la file,
    paiements en attente, délais, et la purge si elle n'a pas tourné depuis 24 heures.
    """
    battre()
    envoyes = traiter_file_sms()
    relus, conclus = verifier_paiements_en_attente()
    resultat = {'sms_envoyes': envoyes, 'paiements_relus': relus, 'paiements_conclus': conclus,
                'delais': passage_delais(), 'purge': None}
    if purge_due():
        resultat['purge'] = purger(timezone.now() - timedelta(days=settings.DUREE_CONSERVATION_JOURS))
        rapprocher()
        battre(PROCESSUS_PURGE)
    logger.info("Passage planifié : %s", resultat)
    return resultat


class Command(BaseCommand):
    help = "Tâches de fond : file des SMS (chaque minute) et délais des dossiers (toutes les 15 minutes)."

    def add_arguments(self, parser):
        parser.add_argument('--une-fois', action='store_true', help="Un seul passage, puis arrêt.")

    def handle(self, *args, **options):
        dernier_passage_delais = 0.0
        derniere_verification_paiements = 0.0
        derniere_purge = 0.0
        while True:
            close_old_connections()
            debut = time.monotonic()
            try:
                battre()
                envoyes = traiter_file_sms()
                if envoyes:
                    logger.info("%s SMS envoyé(s) depuis la file.", envoyes)
                if options['une_fois'] or debut - derniere_verification_paiements >= INTERVALLE_PAIEMENTS:
                    relus, conclus = verifier_paiements_en_attente()
                    derniere_verification_paiements = debut
                    if relus:
                        logger.info("Paiements en attente relus chez Jèko : %s, conclus : %s.", relus, conclus)
                if options['une_fois'] or debut - dernier_passage_delais >= INTERVALLE_DELAIS:
                    resultat = passage_delais()
                    dernier_passage_delais = debut
                    logger.info("Délais traités : %s", resultat)
                    if options['une_fois']:
                        self.stdout.write(f"SMS envoyés : {envoyes} ; délais : {resultat}")
                if not options['une_fois'] and debut - derniere_purge >= INTERVALLE_PURGE:
                    purge = purger(timezone.now() - timedelta(days=settings.DUREE_CONSERVATION_JOURS))
                    derniere_purge = debut
                    logger.info("Purge des données personnelles : %s", purge)
                    rapprocher()
            except Exception:
                # Une erreur ne doit pas arrêter le processus : elle est journalisée et le passage suivant réessaie
                logger.exception("Erreur pendant les tâches de fond.")
                if options['une_fois']:
                    raise
            if options['une_fois']:
                return
            time.sleep(max(1.0, INTERVALLE_SMS - (time.monotonic() - debut)))
