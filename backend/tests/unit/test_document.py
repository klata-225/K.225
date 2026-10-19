from unittest import mock

from notification.models.notification import Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from transaction.models.transaction import Transaction


class AlerteCorrespondanceTestCase(BaseTestCase):
    """
    Le moteur prévient le propriétaire qu'une pièce correspondante existe.
    Il ne crée jamais de dossier : c'est au propriétaire de réclamer.
    """

    def setUp(self):
        self.perdant = creer_compte()
        self.inventeur = creer_compte()

    def alertes(self, compte=None):
        return Notification.objects.filter(destinataire=compte or self.perdant, type_notif='MATCH').count()

    def test_alerte_quand_la_perte_est_declaree_apres(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur)
        with self.executer_on_commit():
            perte = creer_perte(self.perdant)
        self.assertEqual(self.alertes(), 1)
        perte.refresh_from_db()
        self.assertEqual(perte.statut, 'en_recherche')
        self.assertFalse(Transaction.objects.exists())

    def test_alerte_quand_la_decouverte_est_declaree_apres(self):
        with self.executer_on_commit():
            creer_perte(self.perdant, numero_document='CI-112233', nom_proprietaire='KOFFI KOFFI')
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='ci 112233', nom_sur_document='Koffi Koffi')
        self.assertEqual(self.alertes(), 1)

    def test_une_seule_alerte_par_piece(self):
        with self.executer_on_commit():
            decouverte = creer_decouverte(self.inventeur)
        with self.executer_on_commit():
            perte = creer_perte(self.perdant)
        with self.executer_on_commit():
            decouverte.lieu_decouverte = 'Yopougon'
            decouverte.save()
        with self.executer_on_commit():
            perte.lieu_perte = 'Treichville'
            perte.save()
        self.assertEqual(self.alertes(), 1)

    def test_nom_partiel_ne_declenche_rien(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='', nom_sur_document='KONE AMADOU')
        with self.executer_on_commit():
            creer_perte(self.perdant, numero_document='', nom_proprietaire='KONE')
        self.assertEqual(self.alertes(), 0)

    def test_numeros_differents_ne_declenchent_rien(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='CI-1')
        with self.executer_on_commit():
            creer_perte(self.perdant, numero_document='CI-2')
        self.assertEqual(self.alertes(), 0)

    def test_pas_d_alerte_pour_sa_propre_piece(self):
        with self.executer_on_commit():
            creer_decouverte(self.perdant)
        with self.executer_on_commit():
            creer_perte(self.perdant)
        self.assertEqual(self.alertes(), 0)

    def test_sans_compte_pas_d_alerte_avant_verification(self):
        """Une déclaration sans compte n'envoie aucun SMS tant que le numéro n'est pas vérifié."""
        with self.executer_on_commit():
            creer_decouverte(self.inventeur)
        with mock.patch('notification.services.envoyer_sms') as sms:
            with self.executer_on_commit():
                creer_perte(None, telephone_contact='+2250799999999')
        sms.assert_not_called()

        # Numéro vérifié : la déclaration rejoint le compte et l'alerte part
        from document.rattachement import rattacher_declarations
        from notification.services import traiter_file_sms
        compte = creer_compte(telephone='+2250799999999')
        with mock.patch('notification.services.envoyer_sms') as sms:
            with self.executer_on_commit():
                self.assertEqual(rattacher_declarations(compte), 1)
            traiter_file_sms()
        self.assertEqual(self.alertes(compte), 1)
        sms.assert_called_once()
        self.assertEqual(sms.call_args.args[0], '+2250799999999')

    def test_piece_non_publiee_ne_declenche_rien(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, frais_payes=False)
        with self.executer_on_commit():
            creer_perte(self.perdant)
        self.assertEqual(self.alertes(), 0)
