from rest_framework.permissions import BasePermission


def agent_de(utilisateur):
    """Profil agent actif de l'utilisateur, ou None."""
    if not utilisateur or not utilisateur.is_authenticated or not utilisateur.is_active:
        return None
    agent = getattr(utilisateur, 'agent', None)
    if agent is None or not agent.active or not agent.commissariat.active:
        return None
    return agent


class EstAgent(BasePermission):
    """Réservé aux agents créés par l'administration KLATA et rattachés à un poste."""
    message = "Espace réservé aux agents des commissariats partenaires."

    def has_permission(self, request, view):
        return agent_de(request.user) is not None
