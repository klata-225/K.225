from django.test import SimpleTestCase, TestCase
from django.core.management import call_command
from rest_framework.test import APIClient


class SanteTestCase(TestCase):
    """Vérifications rapides : l'API répond et protège ses routes."""

    def test_route_publique(self):
        self.assertEqual(APIClient().get('/api/document/types/').status_code, 200)

    def test_routes_protegees(self):
        client = APIClient()
        for url in ['/api/document/pertes/', '/api/document/decouvertes/',
                    '/api/transaction/transactions/', '/api/transaction/paiements/',
                    '/api/notification/', '/api/compte/profil/']:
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
