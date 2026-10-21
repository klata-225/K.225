"""
Suppression du compte à la demande de la personne (loi n° 2013-450, droit à
l'effacement).

Refusée tant qu'il y a de l'argent ou un dossier en jeu (dossier en cours,
retrait demandé, solde). Sinon le compte n'est pas effacé mais anonymisé :
l'historique financier (dossiers, retraits, reversements) reste exact pour la
comptabilité, rattaché à un compte qui ne désigne plus personne.

- nom, adresse, ville, e-mail vidés ; photos d'identité supprimées du stockage ;
- téléphone remplacé par une valeur unique, non joignable (« supprime… ») ;
- déclarations encore ouvertes closes, leurs données personnelles effacées ;
- notifications supprimées ; compte désactivé ; jetons de rafraîchissement révoqués.
"""
import logging
import uuid

from django.db import transaction as db_transaction

logger = logging.getLogger('klata.compte')

PREFIXE_SUPPRIME = 'supprime'


class ErreurSuppression(Exception):
    pass


def telephone_anonyme():
    # 20 caractères au plus (taille du champ), sans « + » : aucun SMS ne peut partir
    return f"{PREFIXE_SUPPRIME}{uuid.uuid4().hex[:12]}"


def revoquer_jetons(compte):
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
    for jeton in OutstandingToken.objects.filter(user=compte):
        BlacklistedToken.objects.get_or_create(token=jeton)


def supprimer_compte(compte):
    from base.management.commands.purger_donnees import (
        effacer_decouverte,
        effacer_identite_compte,
        effacer_perte,
    )
    from compte.models import Compte
    from transaction.portefeuille import argent_en_jeu

    with db_transaction.atomic():
        # Verrou : pas de retrait ni de dossier créé pendant la suppression
        compte = Compte.objects.select_for_update().get(pk=compte.pk)
        raison = argent_en_jeu(compte)
        if raison:
            raise ErreurSuppression(f"Votre compte ne peut pas encore être supprimé. {raison}")

        for perte in compte.declarations_perte.all():
            effacer_perte(perte)
        compte.declarations_perte.update(active=False, statut='cloture', telephone_contact='')
        for decouverte in compte.declarations_decouverte.all():
            effacer_decouverte(decouverte)
        compte.declarations_decouverte.update(active=False, statut='cloture')
        effacer_identite_compte(compte)
        compte.notifications.all().delete()

        anonyme = telephone_anonyme()
        compte.telephone = anonyme
        compte.username = anonyme
        compte.first_name = ''
        compte.last_name = ''
        compte.email = ''
        compte.ville = ''
        compte.adresse = ''
        compte.is_active = False
        compte.is_verified = False
        compte.set_unusable_password()
        compte.save()
        revoquer_jetons(compte)
    logger.info("Compte %s supprimé à la demande de son titulaire (anonymisé).", compte.pk)
    return compte
