from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken


class BaseTestCase(TestCase):
    """
    Classe de base pour tous les tests de KLATA.
    Toute configuration globale pour les tests peut être placée ici.
    """

    def client_pour(self, compte):
        """Client API authentifié par JWT pour le compte donné."""
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(compte).access_token}')
        return client

    def client_guichet(self, agent):
        """Client API d'un agent connecté au guichet (jetons marqués par commissariat/connexion.py)."""
        from commissariat.connexion import jetons
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {jetons(agent)['access']}")
        return client

    def executer_on_commit(self):
        """
        Le rapprochement s'exécute après validation de la transaction :
        à utiliser comme `with self.executer_on_commit():` autour des créations.
        """
        return self.captureOnCommitCallbacks(execute=True)
