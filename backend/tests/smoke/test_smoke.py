from django.test import SimpleTestCase, TestCase
from django.core.management import call_command
from rest_framework.test import APIClient


class SanteTestCase(TestCase):
    """Vérifications rapides : l'API répond et protège ses routes."""

    def test_route_publique(self):
        self.assertEqual(APIClient().get('/api/v1/document/types/').status_code, 200)

    def test_routes_protegees(self):
        client = APIClient()
        for url in ['/api/v1/document/pertes/', '/api/v1/document/decouvertes/',
                    '/api/v1/transaction/transactions/', '/api/v1/transaction/paiements/',
                    '/api/v1/notification/', '/api/v1/compte/profil/']:
            self.assertEqual(client.get(url).status_code, 401, url)


class ConfigurationTestCase(SimpleTestCase):

    def test_system_check(self):
        call_command('check', fail_level='WARNING')


class DocumentationTestCase(TestCase):

    def test_schema_swagger_generable(self):
        """Le schéma OpenAPI se génère sans conflit (nécessaire à /api/docs/)."""
        from drf_yasg import openapi
        from drf_yasg.generators import OpenAPISchemaGenerator

        schema = OpenAPISchemaGenerator(openapi.Info(title='KLATA', default_version='v1')).get_schema(public=True)
        self.assertIn('/commissariat/depots/', schema['paths'])


class FormatErreurTestCase(TestCase):
    """Toutes les erreurs ont la forme {"erreur": "..."} (+ "champs" pour les saisies), en français."""

    def test_non_connecte(self):
        self.assertEqual(APIClient().get('/api/v1/compte/profil/').json(), {'erreur': 'Connectez-vous pour continuer.'})

    def test_introuvable(self):
        self.assertEqual(APIClient().get('/api/v1/document/types/99999/').json(), {'erreur': 'Ressource introuvable.'})

    def test_methode_interdite(self):
        reponse = APIClient().delete('/api/v1/document/types/')
        self.assertEqual(reponse.status_code, 405)
        self.assertEqual(reponse.json(), {'erreur': 'Action non autorisée.'})

    def test_saisie_invalide(self):
        corps = APIClient().post('/api/v1/compte/otp/envoyer/', {'telephone': '07'}, format='json').json()
        self.assertEqual(set(corps), {'erreur', 'champs'})
        self.assertIn('telephone', corps['champs'])
        self.assertEqual(corps['erreur'], corps['champs']['telephone'][0])
