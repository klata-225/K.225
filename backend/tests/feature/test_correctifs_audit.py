"""
Non-régression des bugs relevés par l'audit (numéros du rapport d'audit).
"""
from datetime import date, datetime, timedelta

from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone

from commissariat.models import Alerte, Depot
from document.models import DeclarationDecouverte, DeclarationPerte
from localisation.models import JourFerie
from tests.support.factories import creer_compte, creer_decouverte
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction import services
from transaction.models import ReferencePaiement
from transaction.models.transaction import Transaction

BASE = '/api/v1/commissariat/'
URL = '/api/v1/transaction/transactions/'


def deposer(client, code):
    return client.post(f'{BASE}depots/', {
        'code_dossier': code, 'etat': 'bon', 'numero_piece_deposant': 'CI-1',
        'identite_verifiee': True, 'piece_conforme': True,
    }, format='json')


class RemboursementApresDepotTestCase(DossierTestCase):
    """Bug 1 : une pièce déposée ne peut plus être remboursée (sinon elle reste bloquée)."""

    def test_admin_ne_peut_pas_rembourser_une_piece_deposee(self):
        self.payer()
        deposer(self.client_pour(creer_agent().compte), self.transaction.code_depot)
        client_admin = self.client_pour(creer_compte(is_staff=True))
        self.assertEqual(client_admin.post(f'{self.url}rembourser/').status_code, 400)

    def test_tache_planifiee_ne_rembourse_pas_apres_un_depot_concurrent(self):
        self.payer()
        deposer(self.client_pour(creer_agent().compte), self.transaction.code_depot)
        # La tâche a lu le dossier avant le dépôt : le verrou revérifie
        with self.assertRaises(services.ErreurMetier):
            services.rembourser(self.transaction.pk)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')


class GuichetCloisonneTestCase(DossierTestCase):
    """Bug 3 : un agent ne voit que ce qui concerne son poste, et les essais au hasard sont bloqués."""

    def setUp(self):
        super().setUp()
        cache.clear()
        self.payer()
        self.agent_plateau = self.client_pour(creer_agent('ABJ-01').compte)
        self.agent_yopougon = self.client_pour(creer_agent('ABJ-16').compte)

    def tearDown(self):
        cache.clear()

    def test_code_retrait_visible_seulement_au_poste_de_garde(self):
        deposer(self.agent_plateau, self.transaction.code_depot)
        code = self.transaction.code_retrait
        self.assertEqual(self.agent_plateau.get(f'{BASE}dossiers/{code}/').status_code, 200)
        self.assertEqual(self.agent_yopougon.get(f'{BASE}dossiers/{code}/').status_code, 404)

    def test_code_depot_d_un_dossier_depose_ailleurs_invisible(self):
        deposer(self.agent_plateau, self.transaction.code_depot)
        self.assertEqual(self.agent_yopougon.get(f'{BASE}dossiers/{self.transaction.code_depot}/').status_code, 404)

    def test_dossier_clos_invisible(self):
        Transaction.objects.update(statut='rembourse')
        self.assertEqual(self.agent_plateau.get(f'{BASE}dossiers/{self.transaction.code_depot}/').status_code, 404)

    @override_settings(GUICHET_ECHECS_MAX_HEURE=3)
    def test_essais_au_hasard_bloques(self):
        for i in range(3):
            self.assertEqual(self.agent_plateau.get(f'{BASE}dossiers/DEP-00000{i}/').status_code, 404)
        # Même le bon code est refusé pendant le blocage
        self.assertEqual(self.agent_plateau.get(f'{BASE}dossiers/{self.transaction.code_depot}/').status_code, 429)
        self.assertEqual(deposer(self.agent_plateau, self.transaction.code_depot).status_code, 429)


class DoubleClicPaiementTestCase(DossierTestCase):
    """Bugs 4 et 11 : aucun paiement n'est perdu, même avec plusieurs liens."""

    def test_double_clic_renvoie_le_meme_lien(self):
        premier = self.client_perdant.post(f'{self.url}initier_sequestre/').json()['lien_paiement']
        second = self.client_perdant.post(f'{self.url}initier_sequestre/').json()['lien_paiement']
        self.assertEqual(premier, second)
        self.assertEqual(ReferencePaiement.objects.count(), 1)

    def test_paiement_avec_un_ancien_lien_reconnu(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        ancienne = ReferencePaiement.objects.get().reference
        ReferencePaiement.objects.update(created_at=timezone.now() - timedelta(hours=2))
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.assertEqual(ReferencePaiement.objects.count(), 2)
        # Le propriétaire a payé avec le premier lien
        self.assertEqual(self.webhook(reference=ancienne).status_code, 200)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_succes_apres_echec_sur_la_meme_reference(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.webhook(statut='FAILED')
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'echoue')
        # Genius Pay confirme finalement le paiement sur la même référence
        reponse = self.webhook()
        self.assertEqual(reponse.json()['message'], 'Transaction séquestre confirmée')
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_paiement_en_double_signale(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        ancienne = ReferencePaiement.objects.get().reference
        ReferencePaiement.objects.update(created_at=timezone.now() - timedelta(hours=2))
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        self.webhook()  # paiement avec le lien courant
        self.webhook(reference=ancienne)  # puis avec l'ancien
        self.assertEqual(ReferencePaiement.objects.get(reference=ancienne).statut, 'doublon')


class DossierAccordeNonPayeTestCase(DossierTestCase):
    """Bug 5 : un dossier accordé mais jamais payé finit par libérer la pièce."""

    def test_expiration_du_delai_de_paiement(self):
        Transaction.objects.update(date_limite_paiement=timezone.now() - timedelta(minutes=1))
        with self.executer_on_commit():
            services.traiter_delais_depot()
        self.transaction.refresh_from_db()
        self.assertFalse(self.transaction.active)
        self.assertEqual(DeclarationDecouverte.objects.get().statut, 'en_attente')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_recherche')

    def test_pas_d_expiration_pendant_un_paiement(self):
        self.client_perdant.post(f'{self.url}initier_sequestre/')
        Transaction.objects.update(date_limite_paiement=timezone.now() - timedelta(minutes=1))
        services.traiter_delais_depot()
        self.transaction.refresh_from_db()
        self.assertTrue(self.transaction.active)


class PerteReutiliseeTestCase(DossierTestCase):
    """Bug 6 : une déclaration de perte ne sert qu'à un dossier à la fois."""

    def test_perte_deja_utilisee_refusee(self):
        autre = creer_decouverte(creer_compte(), numero_document='CI-2')
        reponse = self.client_perdant.post(f'{URL}reclamer/', {
            'decouverte': autre.pk, 'declaration_perte': self.transaction.declaration_perte_id,
        }, format='json')
        self.assertEqual(reponse.status_code, 400)


class DeclarationPendantUneDemandeTestCase(DossierTestCase):
    """Bug 10 : une déclaration engagée dans un dossier ne se modifie ni ne se supprime."""

    def test_decouverte_verrouillee(self):
        url = f'/api/v1/document/decouvertes/{self.transaction.declaration_decouverte_id}/'
        # Après accord, la pièce est réservée ; avant, une demande en cours suffit à la bloquer
        Transaction.objects.update(statut_acces='demande')
        DeclarationDecouverte.objects.update(statut='en_attente')
        self.assertEqual(self.client_inventeur.patch(url, {'lieu_decouverte': 'Ailleurs'}, format='json').status_code, 400)
        self.assertEqual(self.client_inventeur.delete(url).status_code, 400)

    def test_perte_verrouillee(self):
        url = f'/api/v1/document/pertes/{self.transaction.declaration_perte_id}/'
        Transaction.objects.update(statut_acces='demande')
        DeclarationPerte.objects.update(statut='en_recherche')
        self.assertEqual(self.client_perdant.delete(url).status_code, 400)


class NotificationsSansTexteLibreTestCase(DossierTestCase):
    """Bug 7 : le SMS de demande d'accès ne contient aucun texte saisi par le demandeur."""

    def test_sms_a_texte_fixe(self):
        from unittest import mock
        from notification.models import EnvoiSMS
        from notification.services import traiter_file_sms
        decouverte = creer_decouverte(self.inventeur, numero_document='CI-9')
        EnvoiSMS.objects.all().delete()
        with mock.patch('notification.services.envoyer_sms') as sms:
            with self.executer_on_commit():
                self.client_pour(creer_compte()).post(f'{URL}reclamer/', {
                    'decouverte': decouverte.pk,
                    # Les chiffres sont refusés dans un nom ; reste le texte libre en lettres
                    'nom_proprietaire': 'URGENT appelez Moussa et envoyez Argent',
                    'date_perte': '2026-09-01', 'lieu_perte': 'Plateau',
                }, format='json')
            # Rien n'est envoyé pendant la requête : le SMS attend dans la file
            sms.assert_not_called()
            self.assertEqual(traiter_file_sms(), 1)
        self.assertEqual(sms.call_args.args[0], self.inventeur.telephone)
        self.assertNotIn('URGENT', sms.call_args.args[1])


class JoursFeriesTestCase(DossierTestCase):
    """Bug 15 : un jour férié ne compte pas dans le délai de dépôt."""

    @override_settings(DELAI_DEPOT_HEURES=48)
    def test_jour_ferie_saute(self):
        JourFerie.objects.get_or_create(date=date(2026, 9, 22), defaults={'libelle': 'Test'})
        lundi = timezone.make_aware(datetime(2026, 9, 21, 14, 0))
        # Lundi 14 h + 48 h ouvrées, mardi férié -> jeudi 14 h
        self.assertEqual(services.echeance_depot(lundi), timezone.make_aware(datetime(2026, 9, 24, 14, 0)))


class AlertesParPosteTestCase(DossierTestCase):
    """Bug 15 : seul le poste qui a créé une alerte peut la modifier."""

    def test_autre_poste_en_lecture_seule(self):
        auteur = creer_agent('ABJ-01')
        alerte = Alerte.objects.create(
            type_document='Passeport', nom_proprietaire='X Y', date_perte=date(2026, 9, 1),
            motif='test', gravite='HAUTE', agent=auteur,
        )
        autre = self.client_pour(creer_agent('ABJ-02').compte)
        self.assertEqual(autre.get(f'{BASE}alertes/{alerte.pk}/').status_code, 200)
        self.assertEqual(autre.patch(f'{BASE}alertes/{alerte.pk}/', {'motif': 'x'}, format='json').status_code, 403)
        self.assertEqual(autre.post(f'{BASE}alertes/{alerte.pk}/localiser/').status_code, 403)
        self.assertEqual(self.client_pour(auteur.compte).post(f'{BASE}alertes/{alerte.pk}/localiser/').status_code, 200)


class RappelUniqueTestCase(DossierTestCase):
    """Bug 15 : deux exécutions de la tâche n'envoient qu'un rappel."""

    def test_rappel_marque_avant_envoi(self):
        self.payer()
        Transaction.objects.update(date_limite_depot=timezone.now() + timedelta(hours=2))
        premier, _ = services.traiter_delais_depot()
        second, _ = services.traiter_delais_depot()
        self.assertEqual((premier, second), (1, 0))


class PieceNonDeposeeLongtempsTestCase(DossierTestCase):
    """Bug 3 (suite) : une pièce oubliée au commissariat déclenche un rappel au propriétaire."""

    @override_settings(RAPPEL_RETRAIT_JOURS=7)
    def test_rappel_de_retrait(self):
        self.payer()
        deposer(self.client_pour(creer_agent().compte), self.transaction.code_depot)
        Depot.objects.update(date_depot=timezone.now() - timedelta(days=8))
        services.traiter_delais_depot()
        self.assertTrue(Depot.objects.get().rappel_retrait_envoye)


class DepotFrauduleuxTestCase(DossierTestCase):
    """Bug 3 : au dépôt, pas de données du propriétaire ; un faux dépôt peut être annulé par l'admin."""

    def setUp(self):
        super().setUp()
        cache.clear()
        self.payer()
        self.agent = self.client_pour(creer_agent('ABJ-16').compte)

    def tearDown(self):
        cache.clear()

    def test_code_depot_sans_identite_du_proprietaire(self):
        dossier = self.agent.get(f'{BASE}dossiers/{self.transaction.code_depot}/').json()
        self.assertIsNone(dossier['proprietaire'])

    def test_remboursement_force_par_l_admin(self):
        deposer(self.agent, self.transaction.code_depot)
        client_admin = self.client_pour(creer_compte(is_staff=True))
        self.assertEqual(client_admin.post(f'{self.url}rembourser/').status_code, 400)
        reponse = client_admin.post(f'{self.url}rembourser/', {'forcer': True, 'motif': 'dépôt frauduleux'},
                                    format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(Depot.objects.get().statut, 'litige')
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'rembourse')


class SimulationPaiementTestCase(DossierTestCase):
    """Développement local : le propriétaire confirme lui-même un paiement simulé."""

    URL_SIMULATION = '/api/v1/transaction/simulation/payer/'

    def lancer(self):
        return self.client_perdant.post(f'{self.url}initier_sequestre/').json()['reference']

    def test_route_absente_hors_developpement(self):
        # En test, DEBUG est faux : la route répond 404
        reference = self.lancer()
        self.assertEqual(self.client_perdant.post(self.URL_SIMULATION, {'reference': reference},
                                                  format='json').status_code, 404)

    def test_confirmation_simulee(self):
        from django.test import override_settings
        reference = self.lancer()
        with override_settings(DEBUG=True):
            # Un autre compte ne peut pas confirmer le paiement de quelqu'un d'autre
            autre = self.client_pour(creer_compte()).post(self.URL_SIMULATION, {'reference': reference}, format='json')
            self.assertEqual(autre.status_code, 404)
            reponse = self.client_perdant.post(self.URL_SIMULATION, {'reference': reference}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')


class RechercheSansTypeTestCase(DossierTestCase):

    def test_recherche_tous_types(self):
        creer_decouverte(creer_compte(), nom_sur_document='Traore Issa', numero_document='')
        reponse = self.client.post('/api/v1/document/pertes/rechercher/', {'nom_proprietaire': 'Issa Traore'},
                                   format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['resultats'][0]['type_document'], 'cni')


class CorrespondancesDuProprietaireTestCase(DossierTestCase):
    """L'espace du propriétaire liste les pièces qui correspondent à ses pertes."""

    URL = '/api/v1/document/pertes/correspondances/'

    def test_correspondance_puis_reclamation(self):
        from tests.support.factories import creer_perte
        proprietaire = creer_compte()
        client = self.client_pour(proprietaire)
        perte = creer_perte(proprietaire, numero_document='CI-777')
        decouverte = creer_decouverte(creer_compte(), numero_document='CI-777')
        resultats = client.get(self.URL).json()
        self.assertEqual([(r['perte'], r['decouverte']) for r in resultats], [(perte.pk, decouverte.pk)])
        self.assertNotIn('nom_sur_document', resultats[0])
        client.post('/api/v1/transaction/transactions/reclamer/',
                    {'decouverte': decouverte.pk, 'declaration_perte': perte.pk}, format='json')
        self.assertEqual(client.get(self.URL).json(), [])

    def test_connexion_obligatoire(self):
        self.assertEqual(self.client.get(self.URL).status_code, 401)

