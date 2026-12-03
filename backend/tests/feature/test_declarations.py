from decimal import Decimal

from rest_framework.test import APIClient

from document.models import DeclarationDecouverte, DeclarationPerte
from compte.models import Compte
from compte.otp import demander_code
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte

URL_PERTES = '/api/v1/document/pertes/'
URL_DECOUVERTES = '/api/v1/document/decouvertes/'
URL_RECHERCHE = '/api/v1/document/pertes/rechercher/'


class TypesDocumentTestCase(BaseTestCase):

    def test_liste_publique_avec_tarifs(self):
        reponse = APIClient().get('/api/v1/document/types/')
        self.assertEqual(reponse.status_code, 200)
        cni = next(t for t in reponse.json() if t['slug'] == 'cni')
        # 3 000 = 2 500 à l'inventeur + 300 à la police + 200 à KLATA
        self.assertEqual(cni['montant_inventeur'], '2500.00')
        self.assertEqual(cni['part_police'], '300.00')
        self.assertEqual(cni['commission_klata'], '200.00')

    def test_recompense_entierement_repartie(self):
        for type_doc in APIClient().get('/api/v1/document/types/').json():
            total = sum(Decimal(type_doc[c]) for c in ('montant_inventeur', 'part_police', 'commission_klata'))
            self.assertEqual(total, Decimal(type_doc['montant_recompense']), type_doc['slug'])


class DeclarationPerteTestCase(BaseTestCase):

    def setUp(self):
        self.perdant = creer_compte()
        self.client = self.client_pour(self.perdant)

    def donnees(self, **champs):
        valeurs = {
            'type_document': 'cni',
            'nom_proprietaire': 'Kouassi Aya Marie',
            'numero_document': 'CI-998877',
            'date_naissance': '1995-05-15',
            'lieu_naissance': 'Abidjan',
            'date_perte': '2026-09-01',
            'lieu_perte': 'Plateau',
        }
        valeurs.update(champs)
        return valeurs

    def test_creation_avec_slug_frontend(self):
        reponse = self.client.post(URL_PERTES, self.donnees(), format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.json()['perdant'], self.perdant.pk)
        self.assertEqual(reponse.json()['statut'], 'en_recherche')

    def test_type_inconnu(self):
        self.assertEqual(self.client.post(URL_PERTES, self.donnees(type_document='velo'), format='json').status_code, 400)

    def test_date_future_refusee(self):
        reponse = self.client.post(URL_PERTES, self.donnees(date_perte='2099-01-01'), format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_ne_voit_que_ses_declarations(self):
        creer_perte(creer_compte())
        self.assertEqual(self.client.get(URL_PERTES).json()['count'], 0)

    def test_modification_bloquee_apres_match(self):
        perte = creer_perte(self.perdant)
        DeclarationPerte.objects.filter(pk=perte.pk).update(statut='match_trouve')
        reponse = self.client.patch(f'{URL_PERTES}{perte.pk}/', {'lieu_perte': 'Yopougon'}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_suppression_douce(self):
        perte = creer_perte(self.perdant)
        self.assertEqual(self.client.delete(f'{URL_PERTES}{perte.pk}/').status_code, 204)
        perte.refresh_from_db()
        self.assertFalse(perte.active)
        self.assertEqual(perte.statut, 'cloture')

    def test_statut_non_modifiable(self):
        perte = creer_perte(self.perdant)
        self.client.patch(f'{URL_PERTES}{perte.pk}/', {'statut': 'cloture'}, format='json')
        perte.refresh_from_db()
        self.assertEqual(perte.statut, 'en_recherche')


class DeclarationSansCompteTestCase(BaseTestCase):

    def donnees(self, **champs):
        valeurs = {
            'type_document': 'cni',
            'nom_proprietaire': 'Kouassi Aya Marie',
            'date_perte': '2026-09-01',
            'lieu_perte': 'Plateau',
            'telephone_contact': '+225 07 12 34 56 78',
        }
        valeurs.update(champs)
        return valeurs

    def test_declaration_sans_compte(self):
        reponse = APIClient().post(URL_PERTES, self.donnees(), format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        perte = DeclarationPerte.objects.get()
        self.assertIsNone(perte.perdant)
        self.assertEqual(perte.telephone_contact, '+2250712345678')

    def test_numero_obligatoire_sans_compte(self):
        reponse = APIClient().post(URL_PERTES, self.donnees(telephone_contact=''), format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('telephone_contact', reponse.json()['champs'])

    def test_numero_invalide(self):
        reponse = APIClient().post(URL_PERTES, self.donnees(telephone_contact='0712'), format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_consultation_reservee_aux_comptes(self):
        self.assertEqual(APIClient().get(URL_PERTES).status_code, 401)

    def test_rattachement_a_la_verification_du_numero(self):
        APIClient().post(URL_PERTES, self.donnees(), format='json')
        self.assertFalse(DeclarationPerte.objects.get().numero_verifie)
        code = demander_code('+2250712345678')
        reponse = APIClient().post('/api/v1/compte/otp/verifier/', {
            'telephone': '+2250712345678', 'otp_code': code, 'parcours': 'inscription',
        }, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['declarations_rattachees'], 1)
        perte = DeclarationPerte.objects.get()
        compte = Compte.objects.get(telephone='+2250712345678')
        self.assertEqual(perte.perdant, compte)
        self.assertTrue(perte.numero_verifie)
        self.assertEqual(self.client_pour(compte).get(URL_PERTES).json()['count'], 1)

    def test_piece_d_identite_refusee_sans_compte(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from io import BytesIO
        from PIL import Image
        tampon = BytesIO()
        Image.new('RGB', (10, 10)).save(tampon, 'PNG')
        image = SimpleUploadedFile('cni.png', tampon.getvalue(), content_type='image/png')
        reponse = APIClient().post(URL_PERTES, {**self.donnees(), 'piece_identite_recto': image}, format='multipart')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('piece_identite_recto', reponse.json()['champs'])

    def test_connecte_prend_son_numero_par_defaut(self):
        compte = creer_compte()
        donnees = self.donnees()
        del donnees['telephone_contact']
        self.client_pour(compte).post(URL_PERTES, donnees, format='json')
        perte = DeclarationPerte.objects.get()
        self.assertEqual(perte.perdant, compte)
        self.assertEqual(perte.telephone_contact, compte.telephone)


class DeclarationDecouverteTestCase(BaseTestCase):

    def setUp(self):
        self.inventeur = creer_compte()
        self.client = self.client_pour(self.inventeur)

    def test_creation(self):
        reponse = self.client.post(URL_DECOUVERTES, {
            'type_document': 'CNI',
            'nom_sur_document': 'Kouassi Aya Marie',
            'numero_document': 'CI-998877',
            'date_naissance': '1990-05-14',
            'date_decouverte': '2026-09-02',
            'lieu_decouverte': 'Cocody',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertFalse(reponse.json()['frais_payes'])
        self.assertEqual(reponse.json()['date_naissance'], '1990-05-14')

    def test_numero_et_naissance_exiges_pour_une_cni_trouvee(self):
        donnees = {'type_document': 'CNI', 'nom_sur_document': 'Kouassi Aya Marie', 'numero_document': 'CI-998877',
                   'date_naissance': '1990-05-14', 'date_decouverte': '2026-09-02', 'lieu_decouverte': 'Cocody'}
        for champ in ('numero_document', 'date_naissance'):
            with self.subTest(champ=champ):
                reponse = self.client.post(URL_DECOUVERTES, {**donnees, champ: ''}, format='json')
                self.assertEqual(reponse.status_code, 400)
                self.assertIn(champ, reponse.json()['champs'])
        reponse = self.client.post(URL_DECOUVERTES, {**donnees, 'date_naissance': '2999-01-01'}, format='json')
        self.assertIn('date_naissance', reponse.json()['champs'])

    def test_carte_bancaire_sans_numero_ni_naissance(self):
        reponse = self.client.post(URL_DECOUVERTES, {
            'type_document': 'bank-card', 'nom_sur_document': 'Kouassi Aya Marie',
            'date_decouverte': '2026-09-02', 'lieu_decouverte': 'Cocody',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)

    def test_frais_payes_non_modifiable(self):
        decouverte = creer_decouverte(self.inventeur, frais_payes=False)
        self.client.patch(f'{URL_DECOUVERTES}{decouverte.pk}/', {'frais_payes': True}, format='json')
        decouverte.refresh_from_db()
        self.assertFalse(decouverte.frais_payes)

    def test_acces_a_la_declaration_d_un_autre(self):
        autre = creer_decouverte(creer_compte())
        self.assertEqual(self.client.get(f'{URL_DECOUVERTES}{autre.pk}/').status_code, 404)


class RecherchePubliqueTestCase(BaseTestCase):

    def setUp(self):
        creer_decouverte(creer_compte())
        self.client = APIClient()

    def rechercher(self, **donnees):
        return self.client.post(URL_RECHERCHE, {'type_document': 'cni', **donnees}, format='json')

    def test_numero_seul_refuse(self):
        """Le numéro seul ne suffit plus à savoir que la pièce de quelqu'un a été trouvée."""
        self.assertEqual(self.rechercher(numero_document='ci 998877').status_code, 400)

    def test_mauvais_numero_ne_revele_rien(self):
        reponse = self.rechercher(nom_proprietaire='Kouassi Aya Marie', numero_document='CI-000000')
        self.assertFalse(reponse.json()['correspondance'])

    def test_pieces_non_publiees_invisibles(self):
        DeclarationDecouverte.objects.update(frais_payes=False)
        self.assertFalse(self.rechercher(nom_proprietaire='Kouassi Aya Marie').json()['correspondance'])

    def test_par_nom_et_numero(self):
        reponse = self.rechercher(nom_proprietaire='Kouassi Aya Marie', numero_document='ci 998877')
        self.assertEqual(reponse.status_code, 200)
        self.assertTrue(reponse.json()['correspondance'])
        resultat = reponse.json()['resultats'][0]
        # L'identifiant permet de réclamer ; sans connexion, ni nom, ni numéro, ni date, ni lieu
        self.assertEqual(set(resultat), {'id', 'type_document'})
        # Connecté : date et lieu de découverte en plus
        connecte = self.client_pour(creer_compte()).post(URL_RECHERCHE, {
            'type_document': 'cni', 'nom_proprietaire': 'Kouassi Aya Marie', 'numero_document': 'ci 998877',
        }, format='json').json()['resultats'][0]
        self.assertEqual(set(connecte), {'id', 'type_document', 'date_decouverte', 'lieu_decouverte', 'approchant'})

    def test_par_nom_complet(self):
        self.assertTrue(self.rechercher(nom_proprietaire='Aya Marie Kouassi').json()['correspondance'])

    def test_nom_partiel_ne_revele_rien(self):
        self.assertFalse(self.rechercher(nom_proprietaire='Kouassi Aya').json()['correspondance'])

    def test_un_seul_mot_refuse(self):
        self.assertEqual(self.rechercher(nom_proprietaire='A').status_code, 400)

    def test_decouverte_deja_attribuee_non_visible(self):
        DeclarationDecouverte.objects.update(statut='matche')
        self.assertFalse(self.rechercher(nom_proprietaire='Kouassi Aya Marie').json()['correspondance'])
