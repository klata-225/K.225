"""
Alertes de correspondance relancées quand une pièce ou une perte redevient
disponible, et relance de la personne qui n'a pas payé les frais d'annonce.
"""
from datetime import timedelta

from django.utils import timezone

from notification.models.notification import Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import DossierTestCase
from transaction.services import relancer_frais_impayes


def alertes(compte):
    return Notification.objects.filter(destinataire=compte, type_notif='MATCH').count()


class RemiseADispositionTestCase(DossierTestCase):
    """Le propriétaire de DossierTestCase a réclamé la pièce, et l'accès lui a été accordé."""

    def test_piece_redevenue_disponible_previent_les_pertes_declarees_entre_temps(self):
        autre = creer_compte()
        with self.executer_on_commit():
            creer_perte(autre)
        self.assertEqual(alertes(autre), 0)  # pièce réservée : rien à signaler

        with self.executer_on_commit():
            self.assertEqual(self.client_perdant.post(f'{self.url}annuler/').status_code, 204)
        self.assertEqual(alertes(autre), 1)

    def test_perte_repartie_en_recherche_rapprochee_des_nouvelles_pieces(self):
        with self.executer_on_commit():
            creer_decouverte(creer_compte())  # la même pièce, trouvée et publiée par quelqu'un d'autre
        self.assertEqual(alertes(self.perdant), 0)  # perte en cours de dossier : rien à signaler

        with self.executer_on_commit():
            self.assertEqual(self.client_perdant.post(f'{self.url}annuler/').status_code, 204)
        # Prévenu pour la nouvelle pièce, pas pour celle qu'il vient d'abandonner
        self.assertEqual(alertes(self.perdant), 1)


class RelanceFraisTestCase(BaseTestCase):

    def setUp(self):
        self.inventeur = creer_compte()
        self.decouverte = creer_decouverte(self.inventeur, frais_payes=False)
        self.demain = timezone.now() + timedelta(hours=25)

    def relances(self):
        return Notification.objects.filter(destinataire=self.inventeur, type_notif='PAIEMENT')

    def test_une_seule_relance_apres_le_delai(self):
        self.assertEqual(relancer_frais_impayes(timezone.now()), 0)
        self.assertEqual(relancer_frais_impayes(self.demain), 1)
        self.assertEqual(relancer_frais_impayes(self.demain), 0)
        self.assertIn('Activez', self.relances().get().message)

    def test_frais_payes_pas_de_relance(self):
        self.decouverte.frais_payes = True
        self.decouverte.save()
        self.assertEqual(relancer_frais_impayes(self.demain), 0)

    def test_relance_plus_pressante_si_quelqu_un_cherche_la_piece(self):
        creer_perte(creer_compte())
        relancer_frais_impayes(self.demain)
        self.assertIn("Quelqu'un a déclaré la perte", self.relances().get().message)


class ReclamationSansCorrespondanceTestCase(BaseTestCase):
    """« C'est ma pièce » n'est accepté que si la déclaration de perte correspond à la pièce."""

    URL = '/api/v1/transaction/transactions/reclamer/'

    def setUp(self):
        from datetime import date
        self.perdant = creer_compte()
        self.client = self.client_pour(self.perdant)
        self.decouverte = creer_decouverte(creer_compte(), numero_document='', date_naissance=date(1990, 5, 14))
        self.date = date

    def reclamer(self, **champs):
        perte = creer_perte(self.perdant, numero_document='', **champs)
        return self.client.post(self.URL, {'decouverte': self.decouverte.pk, 'declaration_perte': perte.pk},
                                format='json')

    def test_autre_nom_refuse_sans_dire_pourquoi(self):
        reponse = self.reclamer(nom_proprietaire='KONE AMADOU')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('ne correspondent pas', reponse.json()['erreur'])

    def test_homonyme_ne_d_une_autre_date_refuse(self):
        self.assertEqual(self.reclamer(date_naissance=self.date(1972, 7, 7)).status_code, 400)

    def test_nom_proche_avec_la_meme_date_accepte(self):
        reponse = self.reclamer(nom_proprietaire='KOUASSI AYA MARY', date_naissance=self.date(1990, 5, 14))
        self.assertEqual(reponse.status_code, 201, reponse.content)
