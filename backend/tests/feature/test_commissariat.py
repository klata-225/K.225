from datetime import timedelta
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from commissariat.models import Commissariat, Depot
from localisation.models import Ville
from document.models import DeclarationDecouverte, DeclarationPerte
from tests.support.factories import creer_compte
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction.models.transaction import Transaction

BASE = '/api/v1/commissariat/'


def prochain_jour_ouvre():
    """Prochain jour du lundi au vendredi, après aujourd'hui."""
    date = timezone.localdate() + timedelta(days=1)
    while date.weekday() >= 5:
        date += timedelta(days=1)
    return date


def prochain_jour(jour_semaine):
    """Prochaine date (après aujourd'hui) tombant le jour donné (0 = lundi)."""
    date = timezone.localdate() + timedelta(days=1)
    while date.weekday() != jour_semaine:
        date += timedelta(days=1)
    return date


class PostesEtAgentsTestCase(DossierTestCase):

    def test_liste_publique_des_postes(self):
        postes = APIClient().get(f'{BASE}postes/').json()
        self.assertEqual(len(postes), 44)
        plateau = next(p for p in postes if p['code'] == 'ABJ-01')
        self.assertEqual(plateau['libelle'], 'Commissariat du 1er arrondissement - Plateau')
        self.assertEqual(plateau['ville'], 'Abidjan')
        self.assertEqual(plateau['commune'], 'Plateau')
        self.assertIsNotNone(plateau['latitude'])

    def test_filtre_par_commune(self):
        postes = APIClient().get(f'{BASE}postes/?ville=abidjan&commune=Abobo').json()
        self.assertEqual(len(postes), 8)
        self.assertTrue(all(p['commune'] == 'Abobo' for p in postes))

    def test_tri_par_proximite(self):
        # Depuis la cathédrale Saint-Paul du Plateau : le 1er arrondissement est le plus proche
        postes = APIClient().get(f'{BASE}postes/?proche=5.3290,-4.0192').json()
        self.assertEqual(postes[0]['code'], 'ABJ-01')
        self.assertLess(postes[0]['distance_km'], 1)
        # Les postes sans position sont placés à la fin
        self.assertIsNone(postes[-1]['distance_km'])
        self.assertEqual(APIClient().get(f'{BASE}postes/?proche=abc').status_code, 400)

    def test_postes_hors_zone_de_service_masques(self):
        Commissariat.objects.filter(code='ABJ-02').update(ville=Ville.objects.get(nom='Bouaké'))
        codes = [p['code'] for p in APIClient().get(f'{BASE}postes/').json()]
        self.assertNotIn('ABJ-02', codes)

    def test_espace_agent_reserve_aux_agents(self):
        for url in ['moi/', 'depots/', 'alertes/', 'dossiers/DEP-123456/']:
            self.assertEqual(self.client_perdant.get(f'{BASE}{url}').status_code, 403, url)
            self.assertEqual(APIClient().get(f'{BASE}{url}').status_code, 401, url)

    def test_profil_agent(self):
        agent = creer_agent(matricule='552.109')
        reponse = self.client_pour(agent.compte).get(f'{BASE}moi/').json()
        self.assertEqual(reponse['matricule'], '552.109')
        self.assertEqual(reponse['commissariat']['code'], 'ABJ-01')

    def test_agent_desactive_refuse(self):
        agent = creer_agent(active=False)
        self.assertEqual(self.client_pour(agent.compte).get(f'{BASE}moi/').status_code, 403)


class RendezVousTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        self.payer()
        self.plateau = Commissariat.objects.get(code='ABJ-01')

    def planifier(self, commissariat=None, date=None, heure='10:00', client=None):
        return (client or self.client_inventeur).post(f'{self.url}planifier_depot/', {
            'commissariat': (commissariat or self.plateau).pk,
            'date': (date or prochain_jour_ouvre()).isoformat(),
            'heure': heure,
        }, format='json')

    def test_planification(self):
        reponse = self.planifier()
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.json()['rendez_vous']['commissariat'], 'Commissariat du 1er arrondissement - Plateau')
        # Le propriétaire voit le rendez-vous
        self.assertIsNotNone(self.client_perdant.get(self.url).json()['rendez_vous'])

    def test_seul_l_inventeur_planifie(self):
        self.assertEqual(self.planifier(client=self.client_perdant).status_code, 400)

    def test_poste_ferme_refuse(self):
        Commissariat.objects.filter(code='ABJ-16').update(ouvert=False)
        self.assertEqual(self.planifier(Commissariat.objects.get(code='ABJ-16')).status_code, 400)

    def test_ville_non_ouverte_refusee(self):
        Commissariat.objects.filter(code='ABJ-16').update(ville=Ville.objects.get(nom='Bouaké'))
        self.assertEqual(self.planifier(Commissariat.objects.get(code='ABJ-16')).status_code, 400)

    def test_creneau_inconnu_refuse(self):
        self.assertEqual(self.planifier(heure='13:00').status_code, 400)

    def test_apres_la_date_limite_refuse(self):
        self.assertEqual(self.planifier(date=prochain_jour_ouvre() + timedelta(days=14)).status_code, 400)

    def test_dans_le_passe_refuse(self):
        self.assertEqual(self.planifier(date=timezone.localdate() - timedelta(days=1)).status_code, 400)

    def test_week_end(self):
        Transaction.objects.update(date_limite_depot=timezone.now() + timedelta(days=10))
        samedi = prochain_jour(5)
        self.assertEqual(self.planifier(self.plateau, samedi).status_code, 400)  # fermé le week-end par défaut
        Commissariat.objects.filter(pk=self.plateau.pk).update(ouvert_weekend=True)
        self.assertEqual(self.planifier(self.plateau, samedi, '16:00').status_code, 400)  # après-midi fermé
        self.assertEqual(self.planifier(self.plateau, samedi, '09:00').status_code, 200)

    def test_pas_avant_paiement(self):
        Transaction.objects.update(statut='en_attente')
        self.assertEqual(self.planifier().status_code, 400)


class GuichetTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        self.payer()
        self.agent = creer_agent('ABJ-01')
        self.client_agent = self.client_pour(self.agent.compte)

    def deposer(self, code=None, client=None, **champs):
        donnees = {
            'code_dossier': code or self.transaction.code_depot,
            'etat': 'bon',
            'numero_piece_deposant': 'CI-0099887766',
            'identite_verifiee': True,
            'piece_conforme': True,
        }
        donnees.update(champs)
        return (client or self.client_agent).post(f'{BASE}depots/', donnees, format='json')

    def restituer_jusqu_au_qr(self):
        reponse = self.client_agent.post(f'{BASE}reclamations/', {'code_retrait': self.transaction.code_retrait},
                                         format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        reclamation = reponse.json()['id']
        reponse = self.client_agent.post(f'{BASE}reclamations/{reclamation}/valider/', {
            'numero_piece_proprietaire': 'CI-0011223344', 'identite_verifiee': True,
        }, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reclamation, reponse.json()['qr_code_token']

    # --- Consultation ---------------------------------------------------------------

    def test_consultation_par_code_depot(self):
        code = self.transaction.code_depot.replace('-', '').lower()
        reponse = self.client_agent.get(f'{BASE}dossiers/{code}/')
        self.assertEqual(reponse.status_code, 200)
        dossier = reponse.json()
        self.assertEqual(dossier['document']['type_document'], "Carte Nationale d'Identité")
        # Au dépôt, l'identité du propriétaire n'est pas utile : elle n'est pas montrée
        self.assertIsNone(dossier['proprietaire'])
        self.assertNotIn('code_retrait', dossier)

    def test_consultation_par_code_retrait_montre_le_proprietaire(self):
        self.deposer()
        dossier = self.client_agent.get(f'{BASE}dossiers/{self.transaction.code_retrait}/').json()
        self.assertEqual(dossier['proprietaire']['nom'], 'KOUASSI AYA MARIE')

    def test_code_inconnu(self):
        self.assertEqual(self.client_agent.get(f'{BASE}dossiers/DEP-000000/').status_code, 404)

    # --- Dépôt --------------------------------------------------------------------

    def test_depot(self):
        reponse = self.deposer(code=self.transaction.code_depot.replace('-', ' '))
        self.assertEqual(reponse.status_code, 201, reponse.content)
        depot = Depot.objects.get()
        self.assertEqual(depot.statut, 'en_garde')
        self.assertEqual(depot.commissariat, self.agent.commissariat)
        # Le propriétaire reçoit maintenant son code de retrait
        vu = self.client_perdant.get(self.url).json()
        self.assertEqual(vu['code_retrait'], self.transaction.code_retrait)
        self.assertEqual(vu['etape'], 3)
        self.assertEqual(vu['depot']['commissariat'], 'Commissariat du 1er arrondissement - Plateau')
        self.assertIsNone(self.client_inventeur.get(self.url).json()['code_depot'])

    def test_depot_verifications_obligatoires(self):
        self.assertEqual(self.deposer(identite_verifiee=False).status_code, 400)
        self.assertEqual(self.deposer(piece_conforme=False).status_code, 400)

    def test_pas_deux_depots(self):
        self.deposer()
        self.assertEqual(self.deposer().status_code, 400)

    def test_depot_avec_le_code_de_retrait_refuse(self):
        self.assertEqual(self.deposer(code=self.transaction.code_retrait).status_code, 400)

    def test_depot_sans_paiement_refuse(self):
        Transaction.objects.update(statut='rembourse')
        self.assertEqual(self.deposer().status_code, 400)

    def test_registre_limite_au_poste(self):
        self.deposer()
        autre_poste = self.client_pour(creer_agent('ABJ-02').compte)
        self.assertEqual(self.client_agent.get(f'{BASE}depots/').json()['count'], 1)
        self.assertEqual(autre_poste.get(f'{BASE}depots/').json()['count'], 0)

    # --- Restitution ----------------------------------------------------------------

    def test_restitution_complete(self):
        self.deposer()
        reclamation, jeton = self.restituer_jusqu_au_qr()

        # Tant que le propriétaire n'a pas signé, la remise est bloquée
        self.assertEqual(self.client_agent.post(f'{BASE}reclamations/{reclamation}/confirmer-scan/').status_code, 400)

        # Seul le propriétaire du dossier peut signer la décharge
        intrus = self.client_pour(creer_compte())
        self.assertEqual(intrus.post(f'{BASE}decharges/signer/', {'jeton': jeton}, format='json').status_code, 400)
        reponse = self.client_perdant.post(f'{BASE}decharges/signer/', {'jeton': jeton}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertTrue(self.client_agent.get(f'{BASE}reclamations/{reclamation}/statut/').json()['decharge_signee'])

        reponse = self.client_agent.post(f'{BASE}reclamations/{reclamation}/confirmer-scan/')
        self.assertEqual(reponse.status_code, 200, reponse.content)

        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'libere')
        depot = Depot.objects.get()
        self.assertEqual(depot.statut, 'restituee')
        self.assertEqual(depot.numero_piece_proprietaire, 'CI-0011223344')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'cloture')
        self.assertEqual(DeclarationDecouverte.objects.get().statut, 'cloture')
        self.assertEqual(self.client_inventeur.get(self.url).json()['etape'], 4)

    def test_restitution_avec_le_code_de_depot_refusee(self):
        self.deposer()
        reponse = self.client_agent.post(f'{BASE}reclamations/', {'code_retrait': self.transaction.code_depot},
                                         format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_restitution_dans_le_poste_de_garde_uniquement(self):
        self.deposer()
        autre_poste = self.client_pour(creer_agent('ABJ-02').compte)
        reponse = autre_poste.post(f'{BASE}reclamations/', {'code_retrait': self.transaction.code_retrait},
                                   format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_qr_expire(self):
        self.deposer()
        _, jeton = self.restituer_jusqu_au_qr()
        Depot.objects.update(jeton_expire_le=timezone.now() - timedelta(seconds=1))
        reponse = self.client_perdant.post(f'{BASE}decharges/signer/', {'jeton': jeton}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_pas_de_remboursement_apres_restitution(self):
        self.deposer()
        reclamation, jeton = self.restituer_jusqu_au_qr()
        self.client_perdant.post(f'{BASE}decharges/signer/', {'jeton': jeton}, format='json')
        self.client_agent.post(f'{BASE}reclamations/{reclamation}/confirmer-scan/')
        client_admin = self.client_pour(creer_compte(is_staff=True))
        self.assertEqual(client_admin.post(f'{self.url}rembourser/').status_code, 400)


class DelaiDepotTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        self.payer()

    def verifier(self):
        sortie = StringIO()
        with mock.patch('notification.services.envoyer_sms'):
            with self.executer_on_commit():
                call_command('verifier_delais_depot', stdout=sortie)
        return sortie.getvalue()

    def test_rien_a_faire_avant_l_echeance(self):
        self.assertIn('0 rappel(s)', self.verifier())
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_rappel_une_seule_fois(self):
        Transaction.objects.update(date_limite_depot=timezone.now() + timedelta(hours=5))
        self.assertIn('1 rappel(s)', self.verifier())
        self.assertIn('0 rappel(s)', self.verifier())

    def test_remboursement_si_non_depose(self):
        Transaction.objects.update(date_limite_depot=timezone.now() - timedelta(minutes=1))
        self.assertIn('1 dossier(s) remboursé(s)', self.verifier())
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'rembourse')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_recherche')

    def test_pas_de_remboursement_si_depose(self):
        agent = creer_agent()
        self.client_pour(agent.compte).post(f'{BASE}depots/', {
            'code_dossier': self.transaction.code_depot, 'etat': 'bon',
            'numero_piece_deposant': 'CI-1', 'identite_verifiee': True, 'piece_conforme': True,
        }, format='json')
        Transaction.objects.update(date_limite_depot=timezone.now() - timedelta(minutes=1))
        self.assertIn('0 dossier(s) remboursé(s)', self.verifier())


class AlertesTestCase(DossierTestCase):

    def test_creation_et_localisation(self):
        client = self.client_pour(creer_agent().compte)
        reponse = client.post(f'{BASE}alertes/', {
            'type_document': 'Passeport', 'nom_proprietaire': 'Dr. Alassane Diop',
            'motif': 'Voyage médical demain', 'gravite': 'CRITIQUE',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        alerte = reponse.json()
        self.assertEqual(alerte['recompense'], 20000)
        self.assertTrue(alerte['code'].startswith('URG-'))
        self.assertEqual(client.post(f"{BASE}alertes/{alerte['id']}/localiser/").json()['statut'], 'localise')
        self.assertEqual(client.delete(f"{BASE}alertes/{alerte['id']}/").status_code, 405)
