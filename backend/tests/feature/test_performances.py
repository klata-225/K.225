"""Le nombre de requêtes des listes ne doit pas grandir avec le nombre de lignes (N+1)."""
import itertools

from django.db import connection
from django.test.utils import CaptureQueriesContext

from commissariat.models import Commissariat, Depot
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction.models.transaction import Transaction

_numeros = itertools.count(1)


class RequetesListesTestCase(DossierTestCase):

    def ajouter_dossiers(self, nombre):
        agent = creer_agent('ABJ-01')
        for _ in range(nombre):
            i = next(_numeros)
            perte = creer_perte(self.perdant, numero_document=f'CI-N{i}')
            decouverte = creer_decouverte(self.inventeur, numero_document=f'CI-N{i}')
            dossier = Transaction.objects.create(
                perdant=self.perdant, inventeur=self.inventeur, declaration_perte=perte,
                declaration_decouverte=decouverte, montant_recompense=5000, commission_klata=500,
                montant_inventeur=4500, statut='en_sequestre', statut_acces='accorde',
                code_depot=f'DEP-9{i:05d}', code_retrait=f'RET-9{i:05d}',
                rdv_commissariat=Commissariat.objects.get(code='ABJ-01'),
            )
            Depot.objects.create(dossier=dossier, commissariat=agent.commissariat, agent_depot=agent,
                                 etat_piece='bon', numero_piece_deposant='CI-1')
        return agent

    def compter(self, client, url):
        with CaptureQueriesContext(connection) as requetes:
            self.assertEqual(client.get(url).status_code, 200)
        return len(requetes)

    def test_liste_des_dossiers(self):
        self.ajouter_dossiers(2)
        peu = self.compter(self.client_perdant, '/api/v1/transaction/transactions/')
        self.ajouter_dossiers(10)
        beaucoup = self.compter(self.client_perdant, '/api/v1/transaction/transactions/')
        self.assertEqual(peu, beaucoup)

    def test_registre_du_poste(self):
        agent = self.ajouter_dossiers(2)
        client = self.client_pour(agent.compte)
        peu = self.compter(client, '/api/v1/commissariat/depots/')
        Depot.objects.all().delete()
        Transaction.objects.exclude(pk=self.transaction.pk).delete()
        agent2 = self.ajouter_dossiers(12)
        beaucoup = self.compter(self.client_pour(agent2.compte), '/api/v1/commissariat/depots/')
        self.assertLessEqual(beaucoup, peu + 1)  # +1 : profil de l'autre agent
