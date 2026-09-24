from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from compte.models import Compte
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte

URL_ENVOYER = '/api/compte/otp/envoyer/'
URL_VERIFIER = '/api/compte/otp/verifier/'
TEL = '+2250700000001'


class OTPTestCase(BaseTestCase):

    def setUp(self):
        self.client = APIClient()

    def envoyer(self, telephone=TEL, type_compte='PERDANT'):
        return self.client.post(URL_ENVOYER, {'telephone': telephone, 'type_compte': type_compte}, format='json')

    def dernier_code(self, telephone=TEL):
        """Régénère un code connu (le vrai n'est jamais stocké en clair)."""
        compte = Compte.objects.get(telephone=telephone)
        compte.otp_envoye_le = None
        compte.save(update_fields=['otp_envoye_le'])
        return compte.generer_otp()

    def test_envoi_cree_le_compte_sans_exposer_le_code(self):
        reponse = self.envoyer('+225 07 00 00 00 01')
        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn('otp', reponse.json())
        compte = Compte.objects.get(telephone=TEL)
        self.assertEqual(compte.type_compte, 'PERDANT')
        self.assertTrue(compte.otp_hash)
        self.assertEqual(len(compte.otp_hash), 64)

    @override_settings(EXPOSE_OTP=True)
    def test_code_expose_uniquement_si_configure(self):
        self.assertIn('otp', self.envoyer().json())

    def test_type_de_compte_facultatif(self):
        reponse = self.client.post(URL_ENVOYER, {'telephone': TEL}, format='json')
        self.assertEqual(reponse.status_code, 200)

    def test_numero_invalide(self):
        self.assertEqual(self.envoyer('0700000001').status_code, 400)
        self.assertEqual(self.envoyer('+22507000').status_code, 400)

    def test_delai_entre_deux_envois(self):
        self.envoyer()
        self.assertEqual(self.envoyer().status_code, 429)

    def test_verification_reussie(self):
        self.envoyer()
        code = self.dernier_code()
        reponse = self.client.post(URL_VERIFIER, {'telephone': TEL, 'otp_code': code}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertIn('access', reponse.json())
        compte = Compte.objects.get(telephone=TEL)
        self.assertTrue(compte.is_verified)
        self.assertEqual(compte.otp_hash, '')
        # Le code ne peut servir qu'une fois
        reponse = self.client.post(URL_VERIFIER, {'telephone': TEL, 'otp_code': code}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_code_expire(self):
        self.envoyer()
        code = self.dernier_code()
        Compte.objects.filter(telephone=TEL).update(otp_expires=timezone.now() - timedelta(seconds=1))
        reponse = self.client.post(URL_VERIFIER, {'telephone': TEL, 'otp_code': code}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_blocage_apres_trop_d_essais(self):
        self.envoyer()
        code = self.dernier_code()
        faux = '000000' if code != '000000' else '111111'
        for _ in range(5):
            self.client.post(URL_VERIFIER, {'telephone': TEL, 'otp_code': faux}, format='json')
        reponse = self.client.post(URL_VERIFIER, {'telephone': TEL, 'otp_code': code}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_pas_d_enumeration_des_numeros(self):
        reponse = self.client.post(URL_VERIFIER, {'telephone': '+2250799999999', 'otp_code': '123456'}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(reponse.json(), {'erreur': 'Code OTP invalide ou expiré.'})


class ProfilTestCase(BaseTestCase):

    def setUp(self):
        self.compte = creer_compte('PERDANT')
        self.client = self.client_pour(self.compte)

    def test_lecture_et_mise_a_jour(self):
        self.assertEqual(self.client.get('/api/compte/profil/').json()['telephone'], self.compte.telephone)
        reponse = self.client.patch('/api/compte/profil/', {'first_name': 'Aya', 'ville': 'Abidjan'}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['nom_complet'], 'Aya')

    def test_champs_proteges(self):
        self.client.patch('/api/compte/profil/', {'telephone': '+2250711111111', 'is_verified': True}, format='json')
        self.compte.refresh_from_db()
        self.assertNotEqual(self.compte.telephone, '+2250711111111')
        self.assertFalse(self.compte.is_verified)

    def test_suppression_interdite(self):
        self.assertEqual(self.client.delete('/api/compte/profil/').status_code, 405)

    def test_anonyme_refuse(self):
        self.assertEqual(APIClient().get('/api/compte/profil/').status_code, 401)

    def test_createsuperuser_par_telephone(self):
        admin = Compte.objects.create_superuser(telephone='+2250122222222', password='MotDePasse!2026')
        self.assertTrue(admin.is_staff and admin.is_superuser)
        self.assertEqual(admin.username, '+2250122222222')


class JetonTestCase(BaseTestCase):

    def test_rafraichissement_et_deconnexion(self):
        from rest_framework_simplejwt.tokens import RefreshToken
        compte = creer_compte()
        refresh = str(RefreshToken.for_user(compte))
        client = self.client_pour(compte)
        reponse = client.post('/api/compte/token/refresh/', {'refresh': refresh}, format='json')
        self.assertEqual(reponse.status_code, 200)
        nouveau = reponse.json()['refresh']
        self.assertEqual(client.post('/api/compte/deconnexion/', {'refresh': nouveau}, format='json').status_code, 200)
        self.assertEqual(client.post('/api/compte/token/refresh/', {'refresh': nouveau}, format='json').status_code, 401)
