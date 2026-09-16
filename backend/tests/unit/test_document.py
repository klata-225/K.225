from backend.tests.base_testcase import BaseTestCase
from django.contrib.auth import get_user_model
from backend.document.models.type_document import TypeDocument
from backend.document.models.perdu import DeclarationPerte
from backend.document.models.trouver import DeclarationDecouverte
from backend.transaction.models.transaction import Transaction
from backend.notification.models.notification import Notification
from datetime import date

User = get_user_model()

import time

class MatchingEngineTestCase(BaseTestCase):
    def setUp(self):
        # Création des utilisateurs
        self.perdant = User.objects.create_user(username='perdant', password='testpassword')
        self.inventeur = User.objects.create_user(username='inventeur', password='testpassword')
        
        # Création d'un type de document
        self.type_cni = TypeDocument.objects.create(
            nom='CNI',
            description="Carte Nationale d'Identité",
            montant_recompense=5000.00,
            commission_klata=1000.00
        )

    def test_matching_on_perte_creation(self):
        """
        Vérifie qu'un match automatique est créé si la découverte
        existe déjà en base de données avant la déclaration de perte.
        """
        # 1. On crée d'abord le document trouvé (en attente)
        decouverte = DeclarationDecouverte.objects.create(
            inventeur=self.inventeur,
            type_document=self.type_cni,
            numero_document="CI-998877",
            nom_sur_document="KOUASSI AYA MARIE",
            date_decouverte=date.today(),
            lieu_decouverte="Cocody"
        )
        
        # 2. On crée ensuite la déclaration de perte (en recherche)
        perte = DeclarationPerte.objects.create(
            perdant=self.perdant,
            type_document=self.type_cni,
            numero_document="CI-998877",
            nom_proprietaire="KOUASSI AYA MARIE",
            date_naissance=date(1995, 5, 15),
            lieu_naissance="Abidjan",
            date_perte=date.today(),
            lieu_perte="Plateau"
        )
        
        time.sleep(0.5)
        # Recharger depuis la base
        perte.refresh_from_db()
        decouverte.refresh_from_db()
        
        # Vérification des statuts
        self.assertEqual(perte.statut, 'match_trouve')
        self.assertEqual(decouverte.statut, 'matche')
        
        # Vérification de la création de la transaction
        transaction = Transaction.objects.filter(declaration_perte=perte, declaration_decouverte=decouverte).first()
        self.assertIsNotNone(transaction)
        self.assertEqual(transaction.statut, 'en_attente')
        self.assertEqual(transaction.montant_recompense, 5000.00)
        self.assertEqual(transaction.commission_klata, 1000.00)
        self.assertEqual(transaction.montant_inventeur, 4000.00)
        
        # Vérification des notifications
        notif_perdant = Notification.objects.filter(destinataire=self.perdant, type_notif='MATCH').first()
        notif_inventeur = Notification.objects.filter(destinataire=self.inventeur, type_notif='MATCH').first()
        
        self.assertIsNotNone(notif_perdant)
        self.assertIsNotNone(notif_inventeur)

    def test_matching_on_decouverte_creation(self):
        """
        Vérifie qu'un match automatique est créé si la perte
        existe déjà en base de données avant la déclaration de découverte.
        """
        # 1. On crée d'abord la déclaration de perte (en recherche)
        perte = DeclarationPerte.objects.create(
            perdant=self.perdant,
            type_document=self.type_cni,
            numero_document="CI-112233",
            nom_proprietaire="KOFFI KOFFI",
            date_naissance=date(1990, 8, 20),
            lieu_naissance="Yamoussoukro",
            date_perte=date.today(),
            lieu_perte="Adjamé"
        )
        
        # 2. On crée ensuite la déclaration de découverte
        decouverte = DeclarationDecouverte.objects.create(
            inventeur=self.inventeur,
            type_document=self.type_cni,
            numero_document="CI-112233",
            nom_sur_document="KOFFI KOFFI",
            date_decouverte=date.today(),
            lieu_decouverte="Marcory"
        )
        
        time.sleep(0.5)
        # Recharger
        perte.refresh_from_db()
        decouverte.refresh_from_db()
        
        self.assertEqual(perte.statut, 'match_trouve')
        self.assertEqual(decouverte.statut, 'matche')
