from django.test import SimpleTestCase

from base.utils import normaliser_nom, normaliser_numero, normaliser_texte
from document.matching import SCORE_NOM, SCORE_NUMERO, SCORE_NUMERO_ET_NOM, calculer_score


class NormalisationTestCase(SimpleTestCase):

    def test_texte_sans_accents_ni_ponctuation(self):
        self.assertEqual(normaliser_texte("  Kouassi  Aya-Marie "), "KOUASSI AYA MARIE")
        self.assertEqual(normaliser_texte("Éléonore N'Guessan"), "ELEONORE N GUESSAN")

    def test_nom_independant_de_l_ordre(self):
        self.assertEqual(normaliser_nom("Aya Marie Kouassi"), normaliser_nom("KOUASSI aya marie"))

    def test_numero_sans_separateurs(self):
        self.assertEqual(normaliser_numero("ci 998-877"), "CI998877")
        self.assertEqual(normaliser_numero(None), "")


class ScoreTestCase(SimpleTestCase):

    def test_numeros_identiques(self):
        self.assertEqual(calculer_score("CI1", "A B", "CI1", "A B"), SCORE_NUMERO_ET_NOM)
        self.assertEqual(calculer_score("CI1", "A B", "CI1", "C D"), SCORE_NUMERO)

    def test_numeros_differents_bloquent_le_match(self):
        self.assertEqual(calculer_score("CI1", "A B", "CI2", "A B"), 0)

    def test_nom_complet_exige_sans_numero(self):
        self.assertEqual(calculer_score("", "AYA KOUASSI", "", "AYA KOUASSI"), SCORE_NOM)
        self.assertEqual(calculer_score("", "KOUASSI", "", "KOUASSI"), 0)

    def test_nom_partiel_refuse(self):
        self.assertEqual(calculer_score("", "KONE", "", "AMADOU KONE"), 0)
