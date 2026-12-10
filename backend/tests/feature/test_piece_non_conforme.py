"""
Pièce non conforme au guichet : la pièce gardée ne correspond pas au dossier.
Tout est annulé : dossier remboursé, pièce gardée au poste (litige), perte du
propriétaire remise en recherche, rien pour la personne qui l'a déposée.
"""
from decimal import Decimal

from commissariat.models import Depot, JournalGuichet
from document.models import DeclarationPerte
from notification.models import Notification
from tests.feature.test_correctifs_audit import BASE, deposer
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction import portefeuille


class PieceNonConformeTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        self.payer()
        self.agent = creer_agent()
        self.client_agent = self.client_guichet(self.agent)
        self.assertEqual(deposer(self.client_agent, self.transaction.code_depot).status_code, 201)
        self.transaction.refresh_from_db()
        reponse = self.client_agent.post(f'{BASE}reclamations/', {'code_retrait': self.transaction.code_retrait},
                                         format='json')
        self.reclamation = reponse.json()['id']

    def declarer(self, client=None, **donnees):
        return (client or self.client_agent).post(f'{BASE}reclamations/{self.reclamation}/non-conforme/',
                                                  donnees, format='json')

    def test_tout_est_annule(self):
        reponse = self.declarer(remarque='Photo différente du dossier')
        self.assertEqual(reponse.status_code, 200, reponse.content)

        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'rembourse')
        self.assertEqual(Depot.objects.get().statut, 'litige')
        # La perte du propriétaire repart en recherche
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_recherche')
        # Rien pour la personne qui a déposé la pièce
        self.assertEqual(portefeuille.solde(self.inventeur)['disponible'], Decimal('0'))
        self.assertTrue(Notification.objects.filter(destinataire=self.inventeur, titre='Dossier annulé').exists())
        self.assertTrue(Notification.objects.filter(destinataire=self.perdant, titre='Remboursement').exists())
        acte = JournalGuichet.objects.filter(action='non_conforme').get()
        self.assertEqual(acte.agent_id, self.agent.pk)

    def test_plus_de_restitution_ensuite(self):
        self.declarer()
        # Le code de retrait ne mène plus à rien, et on ne peut pas déclarer deux fois
        reponse = self.client_agent.post(f'{BASE}reclamations/', {'code_retrait': self.transaction.code_retrait},
                                         format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(self.declarer().status_code, 400)

    def test_autre_poste_refuse(self):
        autre = self.client_guichet(creer_agent(code_poste='ABJ-12'))
        self.assertEqual(self.declarer(client=autre).status_code, 400)
        self.transaction.refresh_from_db()
        self.assertEqual(self.transaction.statut, 'en_sequestre')

    def test_reserve_aux_agents(self):
        self.assertIn(self.declarer(client=self.client_perdant).status_code, (401, 403))
