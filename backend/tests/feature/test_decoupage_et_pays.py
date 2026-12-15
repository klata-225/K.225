"""
Découpage administratif de la Côte d'Ivoire, liste des pays (ISO 3166-1) et
champs pays des déclarations et du profil. Les données viennent des
migrations (localisation/data/).
"""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from document.matching import decouvertes_correspondantes, pertes_correspondantes
from document.models import DeclarationPerte, TypeDocument
from localisation.models import Commune, Departement, District, Pays, Region, SousPrefecture, Ville
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte

URL = '/api/v1/localisation/'
URL_PERTES = '/api/v1/document/pertes/'
URL_DECOUVERTES = '/api/v1/document/decouvertes/'


class DonneesDecoupageTestCase(TestCase):
    """Comptes par niveau et cohérence de la hiérarchie chargée par migration."""

    def test_comptes_par_niveau(self):
        self.assertEqual(District.objects.count(), 14)
        self.assertEqual(Region.objects.count(), 31)
        # 108 au découpage de 2011-2014, 111 depuis la création de Bonon, Gohitafla et Ouellé
        self.assertEqual(Departement.objects.count(), 111)
        self.assertEqual(SousPrefecture.objects.filter(type='sous_prefecture').count(), 509)
        self.assertEqual(SousPrefecture.objects.filter(type='commune').count(), 10)
        self.assertEqual(Pays.objects.count(), 249)

    def test_bouake_gbeke_vallee_du_bandama(self):
        bouake = Ville.objects.select_related('departement__region__district').get(nom='Bouaké')
        self.assertEqual(bouake.departement.nom, 'Bouaké')
        self.assertEqual(bouake.departement.region.nom, 'Gbêkê')
        self.assertEqual(bouake.departement.region.district.nom, 'Vallée du Bandama')
        self.assertTrue(SousPrefecture.objects.filter(nom='Bouaké', departement__nom='Bouaké').exists())

    def test_districts_autonomes_sans_region(self):
        for nom in ('Abidjan', 'Yamoussoukro'):
            district = District.objects.get(nom=nom)
            self.assertTrue(district.autonome)
            self.assertFalse(district.regions.exists())
            self.assertTrue(district.departements.exists())
            self.assertFalse(district.departements.exclude(region=None).exists())
        self.assertEqual(District.objects.filter(autonome=True).count(), 2)
        # Ailleurs, chaque département a une région du même district
        for departement in Departement.objects.exclude(district__autonome=True).select_related('region'):
            self.assertIsNotNone(departement.region, departement.nom)
            self.assertEqual(departement.region.district_id, departement.district_id, departement.nom)

    def test_communes_d_abidjan(self):
        communes = set(SousPrefecture.objects.filter(type='commune').values_list('nom', flat=True))
        self.assertEqual(communes, {'Abobo', 'Adjamé', 'Attécoubé', 'Cocody', 'Koumassi', 'Marcory', 'Plateau',
                                    'Port-Bouët', 'Treichville', 'Yopougon'})
        self.assertFalse(SousPrefecture.objects.filter(type='commune').exclude(departement__nom='Abidjan').exists())
        abidjan = District.objects.get(nom='Abidjan')
        self.assertFalse(Commune.objects.exclude(district=abidjan).exists())

    def test_rattachement_des_villes(self):
        self.assertEqual(Ville.objects.get(nom='Abidjan').departement.nom, 'Abidjan')
        self.assertEqual(Ville.objects.get(nom='Yamoussoukro').departement.district.nom, 'Yamoussoukro')
        # Village sans sous-préfecture du même nom : laissé sans rattachement plutôt que deviné
        self.assertIsNone(Ville.objects.get(nom='Krinjabo').departement)
        self.assertGreaterEqual(Ville.objects.exclude(departement=None).count(), 149)


class ListesDecoupageTestCase(TestCase):

    def get(self, chemin):
        reponse = APIClient().get(URL + chemin)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def test_pays_tries_par_nom(self):
        pays = self.get('pays/')
        self.assertEqual(len(pays), 249)
        self.assertIn({'code': 'CI', 'code_alpha3': 'CIV', 'nom': "Côte d'Ivoire"}, pays)
        self.assertIn({'code': 'FR', 'code_alpha3': 'FRA', 'nom': 'France'}, pays)
        noms = [p['nom'] for p in pays]
        self.assertEqual(noms, list(Pays.objects.order_by('nom').values_list('nom', flat=True)))

    def test_districts(self):
        districts = self.get('districts/')
        self.assertEqual(len(districts), 14)
        self.assertEqual(set(districts[0]), {'id', 'nom'})

    def test_regions_par_district(self):
        vallee = District.objects.get(nom='Vallée du Bandama')
        regions = self.get(f'regions/?district={vallee.pk}')
        self.assertEqual({r['nom'] for r in regions}, {'Gbêkê', 'Hambol'})
        self.assertEqual(set(regions[0]), {'id', 'nom', 'district'})
        self.assertEqual(len(self.get('regions/')), 31)

    def test_departements_par_region_et_par_district(self):
        gbeke = Region.objects.get(nom='Gbêkê')
        departements = self.get(f'departements/?region={gbeke.pk}')
        self.assertEqual({d['nom'] for d in departements}, {'Béoumi', 'Botro', 'Bouaké', 'Sakassou'})
        self.assertEqual(set(departements[0]), {'id', 'nom', 'region', 'district'})
        yamoussoukro = District.objects.get(nom='Yamoussoukro')
        autonomes = self.get(f'departements/?district={yamoussoukro.pk}')
        self.assertEqual({d['nom'] for d in autonomes}, {'Attiégouakro', 'Yamoussoukro'})
        self.assertEqual({d['region'] for d in autonomes}, {None})
        self.assertEqual(len(self.get('departements/')), 111)

    def test_sous_prefectures_par_departement(self):
        abidjan = Departement.objects.get(nom='Abidjan')
        lieux = self.get(f'sous-prefectures/?departement={abidjan.pk}')
        self.assertEqual(len(lieux), 14)
        self.assertEqual(set(lieux[0]), {'id', 'nom', 'type', 'departement'})
        types = {l['nom']: l['type'] for l in lieux}
        self.assertEqual(types['Yopougon'], 'commune')
        self.assertEqual(types['Anyama'], 'sous_prefecture')

    def test_filtre_non_numerique_refuse(self):
        reponse = APIClient().get(URL + 'regions/?district=abc')
        self.assertEqual(reponse.status_code, 400)


class LieuxTestCase(TestCase):

    def lieux(self, q):
        reponse = APIClient().get(URL + 'lieux/', {'q': q})
        self.assertEqual(reponse.status_code, 200)
        return reponse.json()

    def test_insensible_aux_accents_et_a_la_casse(self):
        for saisie in ('bouake', 'BOUAKÉ', 'Bouaké', 'boua'):
            lieux = self.lieux(saisie)
            self.assertEqual(lieux[0], {
                'type': 'ville', 'id': Ville.objects.get(nom='Bouaké').pk, 'nom': 'Bouaké',
                'libelle': 'Bouaké (Gbêkê)', 'region': 'Gbêkê',
            }, saisie)
        # La sous-préfecture homonyme n'est pas répétée
        self.assertEqual([l['libelle'] for l in self.lieux('bouake')].count('Bouaké (Gbêkê)'), 1)

    def test_villes_d_abord_puis_communes_et_sous_prefectures(self):
        lieux = self.lieux('yop')
        self.assertIn({'type': 'commune', 'nom': 'Yopougon', 'libelle': 'Yopougon (Abidjan)', 'region': None},
                      [{k: l[k] for k in ('type', 'nom', 'libelle', 'region')} for l in lieux])
        ordre = {'ville': 0, 'commune': 1, 'sous_prefecture': 2}
        rangs = [ordre[l['type']] for l in self.lieux('ko')]
        self.assertEqual(rangs, sorted(rangs))

    def test_sous_prefecture_seule(self):
        lieux = self.lieux('dioulatiedougou')
        self.assertEqual([(l['type'], l['libelle'], l['region']) for l in lieux],
                         [('sous_prefecture', 'Dioulatièdougou (Kabadougou)', 'Kabadougou')])

    def test_au_moins_deux_caracteres_et_vingt_resultats(self):
        self.assertEqual(self.lieux('b'), [])
        self.assertEqual(self.lieux(''), [])
        self.assertEqual(len(self.lieux('ou')), 20)


class PaysDeclarationsTestCase(BaseTestCase):

    def setUp(self):
        self.perdant = creer_compte()
        self.client = self.client_pour(self.perdant)

    def donnees_perte(self, **champs):
        valeurs = {
            'type_document': 'passport',
            'nom_proprietaire': 'Kouassi Aya Marie',
            'numero_document': '20AB12345',
            'date_perte': '2026-09-01',
            'lieu_perte': 'Plateau',
        }
        valeurs.update(champs)
        return valeurs

    def test_codes_pays_acceptes_et_rendus_en_alpha2(self):
        reponse = self.client.post(URL_PERTES, self.donnees_perte(pays_delivrance='fr', pays_naissance='SN'),
                                   format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.json()['pays_delivrance'], 'FR')
        self.assertEqual(reponse.json()['pays_naissance'], 'SN')
        perte = DeclarationPerte.objects.get(pk=reponse.json()['id'])
        self.assertEqual(perte.pays_delivrance_id, 'FR')

    def test_pays_facultatifs(self):
        reponse = self.client.post(URL_PERTES, self.donnees_perte(pays_naissance=''), format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertIsNone(reponse.json()['pays_naissance'])
        self.assertIsNone(reponse.json()['pays_delivrance'])

    def test_code_pays_inconnu_refuse(self):
        for valeur in ('XX', 'France', 12):
            reponse = self.client.post(URL_PERTES, self.donnees_perte(pays_delivrance=valeur), format='json')
            self.assertEqual(reponse.status_code, 400, valeur)
            self.assertIn('code ISO', str(reponse.json()))

    def test_decouverte_avec_pays_de_delivrance(self):
        inventeur = self.client_pour(creer_compte())
        reponse = inventeur.post(URL_DECOUVERTES, {
            'type_document': 'passport', 'nom_sur_document': 'Kouassi Aya Marie', 'numero_document': 'P0123456',
            'date_naissance': '1990-05-14', 'date_decouverte': '2026-09-02', 'lieu_decouverte': 'Cocody',
            'pays_delivrance': 'GH',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.json()['pays_delivrance'], 'GH')
        reponse = inventeur.post(URL_DECOUVERTES, {
            'type_document': 'passport', 'nom_sur_document': 'Kouassi Aya Marie',
            'date_decouverte': '2026-09-02', 'lieu_decouverte': 'Cocody', 'pays_delivrance': 'ZZ',
        }, format='json')
        self.assertEqual(reponse.status_code, 400)


class RapprochementPasseportTestCase(BaseTestCase):

    def setUp(self):
        self.passeport = TypeDocument.objects.get(nom='PASSEPORT')
        self.perdant, self.inventeur = creer_compte(), creer_compte()

    def test_pays_differents_pas_de_correspondance(self):
        perte = creer_perte(self.perdant, self.passeport, pays_delivrance_id='FR')
        decouverte = creer_decouverte(self.inventeur, self.passeport, pays_delivrance_id='CI')
        self.assertEqual(decouvertes_correspondantes(perte), [])
        self.assertEqual(pertes_correspondantes(decouverte), [])

    def test_meme_pays_ou_pays_inconnu_correspondent(self):
        perte = creer_perte(self.perdant, self.passeport, pays_delivrance_id='FR')
        meme_pays = creer_decouverte(self.inventeur, self.passeport, pays_delivrance_id='FR')
        sans_pays = creer_decouverte(creer_compte(), self.passeport)
        self.assertEqual(decouvertes_correspondantes(perte), [meme_pays, sans_pays])
        self.assertEqual(pertes_correspondantes(sans_pays), [perte])

    def test_recherche_publique_filtre_le_pays(self):
        creer_decouverte(self.inventeur, self.passeport, pays_delivrance_id='CI')

        def rechercher(**donnees):
            return APIClient().post(URL_PERTES + 'rechercher/', {
                'type_document': 'passport', 'nom_proprietaire': 'Kouassi Aya Marie', **donnees,
            }, format='json').json()['correspondance']

        self.assertTrue(rechercher())
        self.assertTrue(rechercher(pays_delivrance='CI'))
        self.assertFalse(rechercher(pays_delivrance='FR'))

    def test_reclamation_refusee_si_autre_pays(self):
        from transaction.services import ErreurMetier, reclamer
        perte = creer_perte(self.perdant, self.passeport, pays_delivrance_id='FR')
        decouverte = creer_decouverte(self.inventeur, self.passeport, pays_delivrance_id='BF')
        with self.assertRaisesMessage(ErreurMetier, "autre pays"):
            reclamer(self.perdant, decouverte, perte=perte)


class PurgePaysNaissanceTestCase(BaseTestCase):

    def test_pays_de_naissance_purge(self):
        from datetime import timedelta
        from django.utils import timezone
        perte = creer_perte(creer_compte(), pays_naissance_id='FR', pays_delivrance_id='FR', statut='cloture')
        DeclarationPerte.objects.filter(pk=perte.pk).update(updated_at=timezone.now() - timedelta(days=4000))
        call_command('purger_donnees', stdout=StringIO())
        perte.refresh_from_db()
        self.assertIsNone(perte.pays_naissance_id)
        # Le pays de délivrance décrit la pièce, pas la personne : conservé pour les statistiques
        self.assertEqual(perte.pays_delivrance_id, 'FR')
