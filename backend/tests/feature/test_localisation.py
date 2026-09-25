from django.test import TestCase
from rest_framework.test import APIClient

from commissariat.models import Commissariat
from localisation.models import Ville

URL = '/api/v1/localisation/villes/'


class VillesTestCase(TestCase):

    def test_toutes_les_villes_de_cote_d_ivoire(self):
        villes = APIClient().get(URL).json()
        self.assertEqual(len(villes), 172)
        self.assertEqual(len({v['district'] for v in villes}), 14)
        bouake = next(v for v in villes if v['nom'] == 'Bouaké')
        self.assertEqual(bouake['region'], 'Gbêkê')
        self.assertFalse(bouake['service_disponible'])

    def test_abidjan_seule_ville_disponible_en_v1(self):
        villes = APIClient().get(f'{URL}?disponible=1').json()
        self.assertEqual([v['nom'] for v in villes], ['Abidjan'])

    def test_detail_par_slug_avec_communes(self):
        abidjan = APIClient().get(f'{URL}abidjan/').json()
        communes = [c['nom'] for c in abidjan['communes']]
        self.assertEqual(len(communes), 13)
        self.assertIn('Yopougon', communes)
        self.assertEqual(APIClient().get(f"{URL}{abidjan['id']}/").status_code, 200)
        self.assertEqual(APIClient().get(f'{URL}inconnue/').status_code, 404)


class CommissariatsAbidjanTestCase(TestCase):
    """Contrôles de cohérence des données chargées par migration."""

    def test_arrondissements_1_a_42(self):
        numeros = set(Commissariat.objects.exclude(numero_arrondissement=None)
                      .values_list('numero_arrondissement', flat=True))
        self.assertEqual(numeros, set(range(1, 43)))

    def test_tous_rattaches_a_une_commune_d_abidjan(self):
        abidjan = Ville.objects.get(nom='Abidjan')
        self.assertFalse(Commissariat.objects.exclude(ville=abidjan).exists())
        self.assertFalse(Commissariat.objects.filter(commune=None).exists())

    def test_positions_dans_le_district(self):
        for poste in Commissariat.objects.exclude(latitude=None):
            self.assertTrue(5.15 < poste.latitude < 5.60 and -4.30 < poste.longitude < -3.80, poste.code)

    def test_postes_fictifs_retires(self):
        self.assertFalse(Commissariat.objects.filter(code__startswith='POL-').exists())
