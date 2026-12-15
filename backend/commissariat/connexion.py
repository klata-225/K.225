"""
Connexion des agents au guichet : matricule + mot de passe.

Le matricule n'est pas secret (badge, documents de service) : c'est le mot de
passe qui protège le guichet. Protections :
- AGENT_CONNEXION_ECHECS_MAX essais faux de suite bloquent le matricule
  AGENT_CONNEXION_BLOCAGE_MINUTES (compteur en base, valable pour tous les
  processus du serveur), en plus de la limite de débit par adresse IP ;
- même message pour un matricule inconnu et un mot de passe faux ;
- le mot de passe donné par l'administration est provisoire : le guichet reste
  fermé tant que l'agent ne l'a pas changé.

Les jetons portent la marque JETON_GUICHET (id de l'agent) : seule cette
connexion ouvre le guichet. Une session ouverte par SMS avec le téléphone de
l'agent reste une session client.
"""
import logging
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import update_last_login
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.utils import timezone
import django.db.transaction as transaction
from rest_framework_simplejwt.tokens import RefreshToken

from commissariat.models import Agent
from compte.models.compte import Compte

logger = logging.getLogger('klata.guichet')

JETON_GUICHET = 'guichet'
MESSAGE_ECHEC = "Matricule ou mot de passe incorrect."


class ErreurConnexion(Exception):
    def __init__(self, message, statut_http=400):
        super().__init__(message)
        self.statut_http = statut_http


def _message_blocage(agent):
    heure = timezone.localtime(agent.bloque_jusqu_au).strftime('%H:%M')
    return f"Trop d'essais faux : connexion bloquée jusqu'à {heure}. Réessayez plus tard ou contactez KLATA."


def connecter(matricule, mot_de_passe):
    """Renvoie l'agent si le matricule et le mot de passe sont bons ; lève ErreurConnexion sinon."""
    maintenant = timezone.now()
    erreur = None
    with transaction.atomic():
        agent = (Agent.objects.select_for_update().select_related('compte', 'commissariat')
                 .filter(matricule__iexact=matricule.strip()).first())
        if agent is None:
            # Même coût qu'un vrai essai : la durée ne révèle pas si le matricule existe
            Compte().set_password(mot_de_passe)
            raise ErreurConnexion(MESSAGE_ECHEC)
        if agent.bloque_jusqu_au and agent.bloque_jusqu_au > maintenant:
            raise ErreurConnexion(_message_blocage(agent), 429)

        if agent.compte.check_password(mot_de_passe):
            agent.echecs_connexion = 0
            agent.bloque_jusqu_au = None
        else:
            # Le compteur est enregistré avant de répondre : l'erreur est levée hors de la transaction
            agent.echecs_connexion += 1
            erreur = ErreurConnexion(MESSAGE_ECHEC)
            if agent.echecs_connexion >= settings.AGENT_CONNEXION_ECHECS_MAX:
                agent.echecs_connexion = 0
                agent.bloque_jusqu_au = maintenant + timedelta(minutes=settings.AGENT_CONNEXION_BLOCAGE_MINUTES)
                erreur = ErreurConnexion(_message_blocage(agent), 429)
                logger.warning("Matricule %s bloqué après des essais faux.", agent.matricule)
        agent.save(update_fields=['echecs_connexion', 'bloque_jusqu_au'])
    if erreur:
        raise erreur

    # Mot de passe bon : on peut dire pourquoi l'accès est refusé
    if not agent.active or not agent.commissariat.active or not agent.compte.is_active:
        raise ErreurConnexion("Ce compte agent est désactivé. Contactez KLATA.", 403)
    update_last_login(None, agent.compte)
    logger.info("Connexion au guichet : agent %s, poste %s.", agent.matricule, agent.commissariat.code)
    return agent


def jetons(agent):
    """Jetons JWT de l'agent, marqués pour le guichet (la marque passe au jeton d'accès et aux renouvellements)."""
    refresh = RefreshToken.for_user(agent.compte)
    refresh[JETON_GUICHET] = agent.pk
    return {'access': str(refresh.access_token), 'refresh': str(refresh)}


def changer_mot_de_passe(agent, actuel, nouveau):
    """Remplace le mot de passe (provisoire ou non) et ouvre le guichet. Lève ErreurConnexion sinon."""
    compte = agent.compte
    if not compte.check_password(actuel):
        raise ErreurConnexion("Le mot de passe actuel est incorrect.")
    if nouveau == actuel:
        raise ErreurConnexion("Choisissez un mot de passe différent de l'actuel.")
    try:
        validate_password(nouveau, user=compte)
    except ValidationError as exc:
        raise ErreurConnexion(' '.join(exc.messages))
    with transaction.atomic():
        compte.set_password(nouveau)
        compte.save(update_fields=['password'])
        agent.mot_de_passe_provisoire = False
        agent.save(update_fields=['mot_de_passe_provisoire'])


def definir_mot_de_passe_provisoire(agent, mot_de_passe):
    """Administration : donne un mot de passe provisoire et lève un éventuel blocage."""
    with transaction.atomic():
        agent.compte.set_password(mot_de_passe)
        agent.compte.save(update_fields=['password'])
        agent.mot_de_passe_provisoire = True
        agent.echecs_connexion = 0
        agent.bloque_jusqu_au = None
        agent.save(update_fields=['mot_de_passe_provisoire', 'echecs_connexion', 'bloque_jusqu_au'])
