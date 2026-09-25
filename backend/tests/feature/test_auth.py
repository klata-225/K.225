from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from compte.models import CodeOTP, Compte
from compte.otp import ErreurOTP, demander_code
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte

URL_ENVOYER = '/api/v1/compte/otp/envoyer/'
URL_VERIFIER = '/api/v1/compte/otp/verifier/'
TEL = '+2250700000001'


class OTPTestCase(BaseTestCase):

    def setUp(self):
        self.client = APIClient()

    def envoyer(self, telephone=TEL, type_compte='PERDANT', ip='10.0.0.1', **entetes):
        return self.client.post(URL_ENVOYER, {'telephone': telephone, 'type_compte': type_compte},
                                format='json', REMOTE_ADDR=ip, **entetes)

    def verifier(self, code, telephone=TEL):
        return self.client.post(URL_VERIFIER, {'telephone': telephone, 'otp_code': code}, format='json')

    def nouveau_code(self, telephone=TEL):
        """Code connu : le vrai n'est jamais stocké en clair."""
        CodeOTP.objects.filter(telephone=telephone).update(created_at=timezone.now() - timedelta(minutes=5))
        return demander_code(telephone, 'PERDANT')

    def test_envoi_sans_creer_de_compte(self):
        reponse = self.envoyer('+225 07 00 00 00 01')
        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn('otp', reponse.json())
        # Le compte n'est créé qu'à la vérification : pas de comptes fantômes
        self.assertFalse(Compte.objects.filter(telephone=TEL).exists())
        code = CodeOTP.objects.get(telephone=TEL)
        self.assertEqual(len(code.code_hash), 64)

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

    def test_verification_cree_le_compte(self):
        code = self.nouveau_code()
        reponse = self.verifier(code)
        self.assertEqual(reponse.status_code, 200)
        self.assertIn('access', reponse.json())
        compte = Compte.objects.get(telephone=TEL)
        self.assertTrue(compte.is_verified)
        self.assertEqual(compte.type_compte, 'PERDANT')
        # Le code ne peut servir qu'une fois
        self.assertEqual(self.verifier(code).status_code, 400)

    def test_code_expire(self):
        code = self.nouveau_code()
        CodeOTP.objects.filter(telephone=TEL).update(expire_le=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.verifier(code).status_code, 400)

    def test_blocage_apres_trop_d_essais(self):
        code = self.nouveau_code()
        faux = '000000' if code != '000000' else '111111'
        for _ in range(5):
            self.verifier(faux)
        self.assertEqual(self.verifier(code).status_code, 400)

    @override_settings(OTP_ECHECS_MAX_24H=6)
    def test_blocage_cumule_par_numero(self):
        """Redemander des codes ne permet pas d'essayer indéfiniment."""
        for _ in range(2):
            code = self.nouveau_code()
            faux = '000000' if code != '000000' else '111111'
            self.verifier(faux)
            self.verifier(faux)
        code = self.nouveau_code()
        faux = '000000' if code != '000000' else '111111'
        self.verifier(faux)
        self.verifier(faux)
        # 6 échecs sur 24 h : même le bon code est refusé, et plus aucun code n'est envoyé
        self.assertEqual(self.verifier(code).status_code, 400)
        with self.assertRaises(ErreurOTP):
            self.nouveau_code()

    @override_settings(OTP_ENVOIS_MAX_24H=3)
    def test_plafond_de_codes_par_numero(self):
        for _ in range(3):
            self.nouveau_code()
        with self.assertRaises(ErreurOTP):
            self.nouveau_code()

    def test_en_tete_x_forwarded_for_ignore(self):
        """Sans proxy de confiance, l'identité limitée est l'adresse réelle, pas l'en-tête du client."""
        from rest_framework.request import Request
        from rest_framework.test import APIRequestFactory
        from rest_framework.throttling import ScopedRateThrottle
        requete = Request(APIRequestFactory().post(URL_ENVOYER, REMOTE_ADDR='10.0.0.1',
                                                   HTTP_X_FORWARDED_FOR='1.2.3.4'))
        self.assertEqual(ScopedRateThrottle().get_ident(requete), '10.0.0.1')

    def test_compte_desactive(self):
        creer_compte(telephone=TEL, is_active=False)
        self.assertEqual(self.envoyer().status_code, 200)
        self.assertFalse(CodeOTP.objects.filter(telephone=TEL).exists())

    def test_pas_d_enumeration_des_numeros(self):
        reponse = self.verifier('123456', telephone='+2250799999999')
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(reponse.json(), {'erreur': 'Code OTP invalide ou expiré.'})


class ProfilTestCase(BaseTestCase):

    def setUp(self):
        self.compte = creer_compte('PERDANT')
        self.client = self.client_pour(self.compte)

    def test_lecture_et_mise_a_jour(self):
        self.assertEqual(self.client.get('/api/v1/compte/profil/').json()['telephone'], self.compte.telephone)
        reponse = self.client.patch('/api/v1/compte/profil/', {'first_name': 'Aya', 'ville': 'Abidjan'}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['nom_complet'], 'Aya')

    def test_champs_proteges(self):
        self.client.patch('/api/v1/compte/profil/', {'telephone': '+2250711111111', 'is_verified': True}, format='json')
        self.compte.refresh_from_db()
        self.assertNotEqual(self.compte.telephone, '+2250711111111')
        self.assertFalse(self.compte.is_verified)

    def test_suppression_interdite(self):
        self.assertEqual(self.client.delete('/api/v1/compte/profil/').status_code, 405)

    def test_anonyme_refuse(self):
        self.assertEqual(APIClient().get('/api/v1/compte/profil/').status_code, 401)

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
        reponse = client.post('/api/v1/compte/token/refresh/', {'refresh': refresh}, format='json')
        self.assertEqual(reponse.status_code, 200)
        nouveau = reponse.json()['refresh']
        self.assertEqual(client.post('/api/v1/compte/deconnexion/', {'refresh': nouveau}, format='json').status_code, 200)
        self.assertEqual(client.post('/api/v1/compte/token/refresh/', {'refresh': nouveau}, format='json').status_code, 401)
