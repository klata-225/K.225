from django.core.exceptions import ValidationError

from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte
from transaction.models.transaction import Transaction


class TransactionModelTestCase(BaseTestCase):

    def setUp(self):
        self.transaction = Transaction.objects.create(
            perdant=creer_compte(),
            inventeur=creer_compte(),
            montant_recompense=5000, commission_klata=500, montant_inventeur=4500,
        )

    def changer(self, statut):
        self.transaction.statut = statut
        self.transaction.save()

    def test_transitions_valides(self):
        self.changer('en_sequestre')
        self.changer('libere')

    def test_paiement_echoue_peut_etre_retente(self):
        self.changer('echoue')
        self.changer('en_attente')

    def test_liberation_sans_paiement_refusee(self):
        with self.assertRaises(ValidationError):
            self.changer('libere')

    def test_retour_arriere_refuse(self):
        self.changer('en_sequestre')
        with self.assertRaises(ValidationError):
            self.changer('echoue')

    def test_montants_figes_apres_paiement(self):
        self.changer('en_sequestre')
        self.transaction.montant_recompense = 1
        with self.assertRaises(ValidationError):
            self.transaction.save()

    def test_commission_et_part_police_superieures_refusees(self):
        with self.assertRaises(ValidationError):
            Transaction.objects.create(montant_recompense=100, commission_klata=60, part_police=60,
                                       montant_inventeur=0)

    def test_part_police_figee_apres_paiement(self):
        self.changer('en_sequestre')
        self.transaction.part_police = 1
        with self.assertRaises(ValidationError):
            self.transaction.save()

    def test_commission_superieure_refusee(self):
        with self.assertRaises(ValidationError):
            Transaction.objects.create(montant_recompense=100, commission_klata=200, montant_inventeur=0)
