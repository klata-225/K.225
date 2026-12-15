from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from commissariat import connexion
from commissariat.models import Agent
from tests.base_testcase import BaseTestCase
from tests.support.scenarios import creer_agent

BASE = '/api/v1/commissariat/'
MOT_DE_PASSE = 'Garde-Plateau-2026'
NOUVEAU = 'Coffre-Fort-Abidjan-7'


class ConnexionAgentTestCase(BaseTestCase):
    """L'agent se connecte au guichet avec son matricule et son mot de passe, sans SMS."""

    def setUp(self):
        self.agent = creer_agent('ABJ-01', matricule='552.109')
        connexion.definir_mot_de_passe_provisoire(self.agent, MOT_DE_PASSE)
        self.anonyme = APIClient()

    def connecter(self, matricule='552.109', mot_de_passe=MOT_DE_PASSE):
        return self.anonyme.post(f'{BASE}connexion/', {'matricule': matricule, 'mot_de_passe': mot_de_passe},
                                 format='json')

    def client_jeton(self, reponse):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {reponse.json()['access']}")
        return client

    def changer(self, client, actuel=MOT_DE_PASSE, nouveau=NOUVEAU):
        return client.post(f'{BASE}mot-de-passe/', {'actuel': actuel, 'nouveau': nouveau}, format='json')

    def test_premiere_connexion_puis_changement_obligatoire(self):
        reponse = self.connecter()
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['agent']['matricule'], '552.109')
        self.assertTrue(reponse.json()['agent']['mot_de_passe_provisoire'])
        client = self.client_jeton(reponse)

        # Mot de passe provisoire : le profil répond, le guichet reste fermé
        self.assertEqual(client.get(f'{BASE}moi/').status_code, 200)
        refus = client.get(f'{BASE}depots/')
        self.assertEqual(refus.status_code, 403)
        self.assertIn('provisoire', refus.json()['erreur'])

        self.assertEqual(self.changer(client).status_code, 200)
        self.assertEqual(client.get(f'{BASE}depots/').status_code, 200)

        # L'ancien mot de passe ne marche plus, le nouveau ouvre directement le guichet
        self.assertEqual(self.connecter().status_code, 400)
        reponse = self.connecter(mot_de_passe=NOUVEAU)
        self.assertFalse(reponse.json()['agent']['mot_de_passe_provisoire'])
        self.assertEqual(self.client_jeton(reponse).get(f'{BASE}depots/').status_code, 200)

    def test_matricule_insensible_a_la_casse_et_aux_espaces(self):
        Agent.objects.filter(pk=self.agent.pk).update(matricule='ABJ-552')
        self.assertEqual(self.connecter(matricule='  abj-552 ').status_code, 200)

    def test_meme_message_pour_matricule_inconnu_et_mot_de_passe_faux(self):
        inconnu = self.connecter(matricule='000.000')
        faux = self.connecter(mot_de_passe='pas-le-bon')
        self.assertEqual(inconnu.status_code, 400)
        self.assertEqual(inconnu.json(), faux.json())
        self.assertNotIn('access', faux.json())

    @override_settings(AGENT_CONNEXION_ECHECS_MAX=3, AGENT_CONNEXION_BLOCAGE_MINUTES=15)
    def test_blocage_apres_essais_faux(self):
        self.assertEqual(self.connecter(mot_de_passe='faux-1').status_code, 400)
        self.assertEqual(self.connecter(mot_de_passe='faux-2').status_code, 400)
        self.assertEqual(self.connecter(mot_de_passe='faux-3').status_code, 429)
        # Bloqué : même le bon mot de passe est refusé
        self.assertEqual(self.connecter().status_code, 429)

        # Le blocage expire ; un succès remet le compteur à zéro
        Agent.objects.filter(pk=self.agent.pk).update(bloque_jusqu_au=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.connecter().status_code, 200)
        self.agent.refresh_from_db()
        self.assertEqual(self.agent.echecs_connexion, 0)

    def test_nouveau_mot_de_passe_provisoire_debloque(self):
        Agent.objects.filter(pk=self.agent.pk).update(bloque_jusqu_au=timezone.now() + timedelta(minutes=10))
        connexion.definir_mot_de_passe_provisoire(self.agent, 'Autre-Provisoire-99')
        self.assertEqual(self.connecter(mot_de_passe='Autre-Provisoire-99').status_code, 200)

    def test_agent_desactive(self):
        Agent.objects.filter(pk=self.agent.pk).update(active=False)
        reponse = self.connecter()
        self.assertEqual(reponse.status_code, 403)
        self.assertNotIn('access', reponse.json())

    def test_changement_refuse(self):
        client = self.client_jeton(self.connecter())
        self.assertEqual(self.changer(client, actuel='pas-le-bon').status_code, 400)
        self.assertEqual(self.changer(client, nouveau=MOT_DE_PASSE).status_code, 400)
        # Trop faible pour les règles de mot de passe de Django
        self.assertEqual(self.changer(client, nouveau='1234').status_code, 400)
        self.agent.refresh_from_db()
        self.assertTrue(self.agent.mot_de_passe_provisoire)

    def test_session_sms_du_telephone_de_l_agent_n_ouvre_pas_le_guichet(self):
        Agent.objects.filter(pk=self.agent.pk).update(mot_de_passe_provisoire=False)
        session_sms = self.client_pour(self.agent.compte)
        for url in ['moi/', 'depots/', 'alertes/', 'inventaires/', 'dossiers/DEP-123456/']:
            self.assertEqual(session_sms.get(f'{BASE}{url}').status_code, 403, url)
        self.assertEqual(self.changer(session_sms).status_code, 403)

    def test_jeton_d_un_autre_agent_refuse(self):
        autre = creer_agent('ABJ-02')
        # Jeton marqué pour un agent, présenté par le compte d'un autre
        jeton = connexion.jetons(autre)
        acces = AccessToken(jeton['access'])
        acces['user_id'] = self.agent.compte.pk
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {acces}')
        self.assertEqual(client.get(f'{BASE}moi/').status_code, 403)

    def test_renouvellement_garde_la_session_guichet(self):
        Agent.objects.filter(pk=self.agent.pk).update(mot_de_passe_provisoire=False)
        refresh = self.connecter().json()['refresh']
        nouveau = self.anonyme.post('/api/v1/compte/token/refresh/', {'refresh': refresh}, format='json')
        self.assertEqual(nouveau.status_code, 200)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {nouveau.json()['access']}")
        self.assertEqual(client.get(f'{BASE}depots/').status_code, 200)
