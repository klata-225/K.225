from datetime import datetime

from django.test import SimpleTestCase, override_settings
from django.utils import timezone

from transaction.services import echeance_depot


def moment(annee, mois, jour, heure=14):
    return timezone.make_aware(datetime(annee, mois, jour, heure, 0))


@override_settings(DELAI_DEPOT_HEURES=48)
class EcheanceDepotTestCase(SimpleTestCase):
    """48 heures ouvrées, sans le samedi ni le dimanche (septembre 2026 : le 21 est un lundi)."""

    def test_en_semaine(self):
        self.assertEqual(echeance_depot(moment(2026, 9, 21)), moment(2026, 9, 23))  # lundi -> mercredi

    def test_paiement_le_vendredi(self):
        self.assertEqual(echeance_depot(moment(2026, 9, 25)), moment(2026, 9, 29))  # vendredi -> mardi

    def test_paiement_le_jeudi(self):
        self.assertEqual(echeance_depot(moment(2026, 9, 24)), moment(2026, 9, 28))  # jeudi -> lundi

    def test_paiement_le_week_end(self):
        # Samedi 14 h : le délai démarre lundi 00 h -> mercredi 00 h
        self.assertEqual(echeance_depot(moment(2026, 9, 26)), moment(2026, 9, 30, 0))
