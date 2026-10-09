"""
Lot 4 : journal d'audit du guichet, pièce signalée volée, inventaire du coffre,
suivi public d'une déclaration, supervision et score de risque.
"""
from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError

from commissariat.journal import verifier_chaine
from commissariat.models import Alerte, Depot, Inventaire, JournalGuichet
from document.models import DeclarationPerte
from tests.feature.test_correctifs_audit import BASE, deposer
from tests.support.factories import creer_compte, creer_decouverte
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction import reversement
from transaction.models import ReversementPolice
from transaction.models.transaction import Transaction
from transaction.risque import evaluer


class JournalGuichetTestCase(DossierTestCase):

    def test_actes_journalises_et_chaine_intacte(self):
        self.payer()
        client_agent = self.client_pour(creer_agent().compte)
        deposer(client_agent, self.transaction.code_depot)
        self.transaction.refresh_from_db()
        client_agent.post(f'{BASE}reclamations/', {'code_retrait': self.transaction.code_retrait}, format='json')
        actions = list(JournalGuichet.objects.order_by('id').values_list('action', flat=True))
        self.assertEqual(actions, ['depot', 'consultation_restitution'])
        self.assertEqual(verifier_chaine(), (2, None))

    def test_modification_detectee(self):
        self.payer()
        deposer(self.client_pour(creer_agent().compte), self.transaction.code_depot)
        JournalGuichet.objects.update(details={'etat': 'tres_abime'})
        with self.assertRaises(CommandError):
            call_command('verifier_journal', stdout=StringIO())


class PieceVoleeTestCase(DossierTestCase):

    def test_depot_d_une_piece_signalee_volee_en_litige(self):
        self.payer()
        agent = creer_agent()
        Alerte.objects.create(type_document='CNI', nom_proprietaire='Kouassi Aya Marie', date_perte='2026-09-01',
                              motif='Vol à l’arraché', gravite='HAUTE', agent=agent, est_vol=True)
        reponse = deposer(self.client_pour(agent.compte), self.transaction.code_depot)
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(Depot.objects.get().statut, 'litige')
        self.assertTrue(JournalGuichet.objects.filter(action='depot_signale_vol').exists())


class InventaireTestCase(DossierTestCase):

    def test_piece_manquante_signalee(self):
        self.payer()
        agent = creer_agent()
        client_agent = self.client_pour(agent.compte)
        deposer(client_agent, self.transaction.code_depot)
        reponse = client_agent.post(f'{BASE}inventaires/', {'presents': []}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.json()['manquants'], [Depot.objects.get().pk])
        reponse = client_agent.post(f'{BASE}inventaires/', {'presents': [Depot.objects.get().pk]}, format='json')
        self.assertTrue(reponse.json()['conforme'])
        self.assertEqual(Inventaire.objects.count(), 2)
        self.assertEqual(len(client_agent.get(f'{BASE}inventaires/').json()), 2)

    def test_reserve_aux_agents(self):
        self.assertEqual(self.client_perdant.post(f'{BASE}inventaires/', {'presents': []}, format='json').status_code, 403)


class SuiviPublicTestCase(DossierTestCase):
    URL = '/api/v1/document/pertes/suivi/'

    def test_suivi_avec_numero_et_telephone(self):
        perte = DeclarationPerte.objects.get()
        self.assertRegex(perte.reference_suivi, r'^PER-[A-Z2-9]{6}$')
        reponse = self.client.post(self.URL, {'reference': perte.reference_suivi.lower(),
                                              'telephone': perte.telephone_contact}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.json()['statut'], perte.statut)
        self.assertIn('pieces_correspondantes', reponse.json())
        self.assertNotIn('nom_proprietaire', reponse.json())

    def test_mauvais_telephone_refuse(self):
        perte = DeclarationPerte.objects.get()
        reponse = self.client.post(self.URL, {'reference': perte.reference_suivi, 'telephone': '+2250100000000'},
                                   format='json')
        self.assertEqual(reponse.status_code, 404)


class SupervisionTestCase(DossierTestCase):
    URL = '/api/v1/supervision/'

    def test_reservee_a_l_equipe(self):
        self.assertEqual(self.client_perdant.get(self.URL).status_code, 403)

    def test_indicateurs_et_postes(self):
        self.payer()
        deposer(self.client_pour(creer_agent().compte), self.transaction.code_depot)
        donnees = self.client_pour(creer_compte(is_staff=True)).get(self.URL).json()
        self.assertEqual(donnees['indicateurs']['dossiers_payes'], 1)
        self.assertEqual(donnees['indicateurs']['sommes_en_sequestre'], 5000)
        poste = next(p for p in donnees['postes'] if p['en_garde'])
        self.assertEqual(poste['en_garde'], 1)
        self.assertEqual(donnees['a_traiter']['ecarts_paiement'], 0)
        # Tant que la pièce n'est pas rendue, rien n'est dû au commissariat
        self.assertEqual(donnees['indicateurs']['parts_police_dues'], 0)
        self.assertEqual(poste['part_police_due'], 0)

    def test_part_police_due_au_poste_qui_a_rendu_la_piece(self):
        self.payer()
        deposer(self.client_pour(creer_agent().compte), self.transaction.code_depot)
        Transaction.objects.filter(pk=self.transaction.pk).update(statut='libere')
        donnees = self.client_pour(creer_compte(is_staff=True)).get(self.URL).json()
        self.assertEqual(donnees['indicateurs']['parts_police_dues'], 550)
        self.assertEqual(donnees['indicateurs']['commissions_encaissees'], 450)
        self.assertEqual(donnees['indicateurs']['recompenses_versees'], 4000)
        self.assertEqual([p['part_police_due'] for p in donnees['postes']], [550])


class ReversementPoliceTestCase(DossierTestCase):
    """La part de la police d'une pièce rendue est reversée au poste, à la main, une seule fois."""
    URL = '/api/v1/supervision/'

    def setUp(self):
        super().setUp()
        self.payer()
        self.agent = creer_agent()
        deposer(self.client_pour(self.agent.compte), self.transaction.code_depot)
        self.equipe = creer_compte(is_staff=True)
        self.poste = self.agent.commissariat

    def rendre(self):
        Transaction.objects.filter(pk=self.transaction.pk).update(statut='libere')

    def supervision(self):
        return self.client_pour(self.equipe).get(self.URL).json()

    def test_rien_a_reverser_avant_la_remise(self):
        with self.assertRaises(reversement.ErreurReversement):
            reversement.preparer(self.poste, self.equipe)

    def test_preparation_puis_versement(self):
        self.rendre()
        ligne = reversement.preparer(self.poste, self.equipe)
        self.assertEqual((ligne.montant, ligne.nombre_dossiers, ligne.statut), (550, 1, 'a_verser'))
        # Préparé mais pas encore viré : la part reste due
        donnees = self.supervision()
        self.assertEqual(donnees['indicateurs']['parts_police_dues'], 550)
        self.assertEqual(donnees['a_traiter']['reversements_police_a_verser'], 1)

        reversement.marquer_verse(ligne, self.equipe, 'WAVE-123')
        donnees = self.supervision()
        self.assertEqual(donnees['indicateurs']['parts_police_dues'], 0)
        self.assertEqual(donnees['indicateurs']['parts_police_versees'], 550)
        self.assertEqual(donnees['a_traiter']['reversements_police_a_verser'], 0)
        self.assertEqual([p['part_police_due'] for p in donnees['postes']], [0])

    def test_une_part_n_est_reversee_qu_une_fois(self):
        self.rendre()
        ligne = reversement.preparer(self.poste, self.equipe)
        with self.assertRaises(reversement.ErreurReversement):
            reversement.preparer(self.poste, self.equipe)
        reversement.marquer_verse(ligne, self.equipe, 'WAVE-123')
        with self.assertRaises(reversement.ErreurReversement):
            reversement.preparer(self.poste, self.equipe)
        with self.assertRaises(reversement.ErreurReversement):
            reversement.marquer_verse(ligne, self.equipe, 'WAVE-456')
        self.assertEqual(ReversementPolice.objects.get().reference, 'WAVE-123')

    def test_reference_du_transfert_obligatoire(self):
        self.rendre()
        ligne = reversement.preparer(self.poste, self.equipe)
        with self.assertRaises(reversement.ErreurReversement):
            reversement.marquer_verse(ligne, self.equipe, '  ')
        ligne.refresh_from_db()
        self.assertEqual(ligne.statut, 'a_verser')

    def test_annulation_remet_la_part_en_attente(self):
        self.rendre()
        ligne = reversement.preparer(self.poste, self.equipe)
        reversement.annuler(ligne, self.equipe)
        self.assertEqual(self.supervision()['indicateurs']['parts_police_dues'], 550)
        nouvelle = reversement.preparer(self.poste, self.equipe)
        self.assertEqual(nouvelle.montant, 550)
        reversement.marquer_verse(nouvelle, self.equipe, 'WAVE-123')
        with self.assertRaises(reversement.ErreurReversement):
            reversement.annuler(nouvelle, self.equipe)

    def test_dossier_rembourse_sans_part_pour_la_police(self):
        Transaction.objects.filter(pk=self.transaction.pk).update(statut='rembourse')
        with self.assertRaises(reversement.ErreurReversement):
            reversement.preparer(self.poste, self.equipe)

    def test_actions_de_l_administration(self):
        self.rendre()
        self.equipe.is_superuser = True
        self.equipe.save()
        self.client.force_login(self.equipe)
        reponse = self.client.post('/admin/commissariat/commissariat/', {
            'action': 'preparer_reversement', '_selected_action': [self.poste.pk],
        }, follow=True)
        self.assertEqual(reponse.status_code, 200)
        ligne = ReversementPolice.objects.get()
        self.assertEqual(ligne.prepare_par, self.equipe)
        url = f'/admin/transaction/reversementpolice/{ligne.pk}/change/'
        self.assertEqual(self.client.post(url, {'reference': 'OM-789'}, follow=True).status_code, 200)
        self.client.post('/admin/transaction/reversementpolice/', {
            'action': 'marquer_verse', '_selected_action': [ligne.pk],
        }, follow=True)
        ligne.refresh_from_db()
        self.assertEqual((ligne.statut, ligne.reference, ligne.traite_par), ('verse', 'OM-789', self.equipe))


class RisqueTestCase(DossierTestCase):

    def test_nombreuses_trouvailles_signalees(self):
        compte = creer_compte()
        for i in range(5):
            creer_decouverte(compte, numero_document=f'CI-R{i}')
        score, raisons = evaluer(compte)
        self.assertGreaterEqual(score, 30)
        self.assertIn('5 pièces déclarées trouvées en 30 jours', raisons)

    def test_compte_ordinaire(self):
        self.assertEqual(evaluer(self.perdant), (0, []))


class ProfilDroitsTestCase(DossierTestCase):
    """Un citoyen ne peut pas se donner lui-même les droits de l'équipe ni valider son identité."""

    def test_is_staff_et_identite_non_modifiables(self):
        verifie_avant = self.perdant.is_verified
        reponse = self.client_perdant.patch('/api/v1/compte/profil/', {
            'is_staff': True, 'identite_verifiee': True, 'is_verified': not verifie_avant, 'first_name': 'Aya',
        }, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.perdant.refresh_from_db()
        self.assertFalse(self.perdant.is_staff)
        self.assertFalse(self.perdant.identite_verifiee)
        self.assertEqual(self.perdant.is_verified, verifie_avant)
        self.assertEqual(self.perdant.first_name, 'Aya')
        self.assertEqual(self.client_perdant.get('/api/v1/supervision/').status_code, 403)

