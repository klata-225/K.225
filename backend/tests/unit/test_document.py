from decimal import Decimal

from document.matching import creer_match
from notification.models.notification import Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from transaction.models.transaction import Transaction


class MatchingEngineTestCase(BaseTestCase):

    def setUp(self):
        self.perdant = creer_compte('PERDANT')
        self.inventeur = creer_compte('INVENTEUR')

    def test_matching_on_perte_creation(self):
        """
        Un match est créé si la découverte existe déjà
        avant la déclaration de perte.
        """
        with self.executer_on_commit():
            decouverte = creer_decouverte(self.inventeur)
        with self.executer_on_commit():
            perte = creer_perte(self.perdant)

        perte.refresh_from_db()
        decouverte.refresh_from_db()
        self.assertEqual(perte.statut, 'match_trouve')
        self.assertEqual(decouverte.statut, 'matche')

        transaction = Transaction.objects.get(declaration_perte=perte, declaration_decouverte=decouverte)
        self.assertEqual(transaction.statut, 'en_attente')
        self.assertEqual(transaction.montant_recompense, Decimal('5000.00'))
        self.assertEqual(transaction.commission_klata, Decimal('500.00'))
        self.assertEqual(transaction.montant_inventeur, Decimal('4500.00'))
        self.assertEqual(transaction.score_correspondance, 100)

        self.assertTrue(Notification.objects.filter(destinataire=self.perdant, type_notif='MATCH').exists())
        self.assertTrue(Notification.objects.filter(destinataire=self.inventeur, type_notif='MATCH').exists())

    def test_matching_on_decouverte_creation(self):
        """
        Un match est créé si la perte existe déjà
        avant la déclaration de découverte.
        """
        with self.executer_on_commit():
            perte = creer_perte(self.perdant, numero_document='CI-112233', nom_proprietaire='KOFFI KOFFI')
        with self.executer_on_commit():
            decouverte = creer_decouverte(self.inventeur, numero_document='ci 112233', nom_sur_document='Koffi Koffi')

        perte.refresh_from_db()
        decouverte.refresh_from_db()
        self.assertEqual(perte.statut, 'match_trouve')
        self.assertEqual(decouverte.statut, 'matche')

    def test_nom_partiel_ne_matche_pas(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='', nom_sur_document='KONE AMADOU')
        with self.executer_on_commit():
            perte = creer_perte(self.perdant, numero_document='', nom_proprietaire='KONE')
        perte.refresh_from_db()
        self.assertEqual(perte.statut, 'en_recherche')
        self.assertFalse(Transaction.objects.exists())

    def test_numeros_differents_ne_matchent_pas(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='CI-1')
        with self.executer_on_commit():
            perte = creer_perte(self.perdant, numero_document='CI-2')
        perte.refresh_from_db()
        self.assertEqual(perte.statut, 'en_recherche')

    def test_nom_complet_sans_numero_matche(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='', nom_sur_document='Marie Aya Kouassi')
        with self.executer_on_commit():
            perte = creer_perte(self.perdant, numero_document='')
        self.assertEqual(Transaction.objects.get(declaration_perte=perte).score_correspondance, 70)

    def test_pas_de_match_avec_soi_meme(self):
        with self.executer_on_commit():
            creer_decouverte(self.perdant)
        with self.executer_on_commit():
            perte = creer_perte(self.perdant)
        perte.refresh_from_db()
        self.assertEqual(perte.statut, 'en_recherche')

    def test_une_decouverte_ne_sert_qu_une_fois(self):
        """Deux pertes identiques : la découverte n'est attribuée qu'à une seule."""
        autre_perdant = creer_compte('PERDANT')
        with self.executer_on_commit():
            decouverte = creer_decouverte(self.inventeur)
        with self.executer_on_commit():
            creer_perte(self.perdant)
        with self.executer_on_commit():
            creer_perte(autre_perdant)
        self.assertEqual(Transaction.objects.filter(declaration_decouverte=decouverte).count(), 1)

    def test_creer_match_refuse_une_declaration_deja_prise(self):
        """Protection contre la concurrence : le second match est abandonné."""
        perte = creer_perte(self.perdant)
        decouverte = creer_decouverte(self.inventeur)
        self.assertIsNotNone(creer_match(perte, decouverte, 100))
        autre_perte = creer_perte(creer_compte('PERDANT'))
        self.assertIsNone(creer_match(autre_perte, decouverte, 100))
        self.assertEqual(Transaction.objects.count(), 1)
