from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


class JWTFacultative(JWTAuthentication):
    """
    Pour les routes publiques qui en disent plus à une personne connectée : un
    jeton valide identifie l'utilisateur, un jeton absent, expiré ou invalide
    laisse la requête anonyme au lieu de la refuser (401).
    """

    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except AuthenticationFailed:
            # InvalidToken hérite d'AuthenticationFailed
            return None
