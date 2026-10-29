from rest_framework.permissions import BasePermission

from commissariat.connexion import JETON_GUICHET


def agent_de(utilisateur):
    """Profil agent actif de l'utilisateur, ou None."""
    if not utilisateur or not utilisateur.is_authenticated or not utilisateur.is_active:
        return None
    agent = getattr(utilisateur, 'agent', None)
    if agent is None or not agent.active or not agent.commissariat.active:
        return None
    return agent


def agent_connecte(request):
    """
    Agent actif dont la session a été ouverte au guichet (matricule + mot de passe), ou None.
    Un jeton obtenu par SMS avec le téléphone de l'agent n'ouvre pas le guichet.
    """
    agent = agent_de(request.user)
    jeton = request.auth
    if agent is None or jeton is None or jeton.get(JETON_GUICHET) != agent.pk:
        return None
    return agent


class EstAgentConnecte(BasePermission):
    """Session du guichet, même avec un mot de passe provisoire (profil, changement de mot de passe)."""
    message = "Espace réservé aux agents des commissariats partenaires."

    def has_permission(self, request, view):
        return agent_connecte(request) is not None


class EstAgent(EstAgentConnecte):
    """Réservé aux agents créés par l'administration KLATA, connectés au guichet avec un mot de passe définitif."""

    def has_permission(self, request, view):
        agent = agent_connecte(request)
        if agent is not None and agent.mot_de_passe_provisoire:
            self.message = "Changez votre mot de passe provisoire avant d'accéder au guichet."
            return False
        return agent is not None
