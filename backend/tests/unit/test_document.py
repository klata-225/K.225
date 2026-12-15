from datetime import date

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

    def test_sans_compte_sms_au_numero_de_contact(self):
        """Une déclaration sans compte est prévenue par SMS au numéro donné, une seule fois."""
        from notification.models import EnvoiSMS
        with self.executer_on_commit():
            creer_decouverte(self.inventeur)
        with self.executer_on_commit():
            perte = creer_perte(None, telephone_contact='+2250799999999')
        sms = EnvoiSMS.objects.get()
        self.assertEqual(sms.telephone, '+2250799999999')
        self.assertIn('Votre pièce a peut-être été retrouvée', sms.texte)
        self.assertIn(perte.reference_suivi, sms.texte)

        # Numéro vérifié ensuite : la déclaration rejoint le compte, sans second SMS,
        # et la pièce apparaît dans ses correspondances
        from document.matching import decouvertes_correspondantes
        from document.rattachement import rattacher_declarations
        compte = creer_compte(telephone='+2250799999999')
        with self.executer_on_commit():
            self.assertEqual(rattacher_declarations(compte), 1)
        self.assertEqual(EnvoiSMS.objects.count(), 1)
        self.assertEqual(self.alertes(compte), 1)  # visible aussi dans l'application
        perte.refresh_from_db()
        self.assertEqual(len(decouvertes_correspondantes(perte)), 1)

    def test_sans_compte_ni_contact_rien(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur)
        with self.executer_on_commit():
            creer_perte(None, telephone_contact='')
        from notification.models import EnvoiSMS
        self.assertFalse(EnvoiSMS.objects.exists())

    def test_homonymes_separes_par_la_date_de_naissance(self):
        """Sans numéro, une date de naissance différente écarte l'homonyme."""
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='', date_naissance=date(1990, 5, 1))
        autre = creer_compte()
        with self.executer_on_commit():
            creer_perte(self.perdant, numero_document='', date_naissance=date(1990, 5, 1))
            creer_perte(autre, numero_document='', date_naissance=date(1972, 3, 9))
        self.assertEqual(self.alertes(), 1)
        self.assertEqual(self.alertes(autre), 0)

    def test_numero_identique_l_emporte_sur_la_date(self):
        """Avec le même numéro, une date de naissance mal recopiée n'empêche pas l'alerte."""
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, date_naissance=date(1990, 5, 1))
        with self.executer_on_commit():
            creer_perte(self.perdant, date_naissance=date(1990, 1, 5))
        self.assertEqual(self.alertes(), 1)

    def test_petite_faute_avec_la_meme_date_de_naissance(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='', nom_sur_document='KOUASSI BRIGITE',
                             date_naissance=date(1990, 5, 1))
        with self.executer_on_commit():
            creer_perte(self.perdant, numero_document='', nom_proprietaire='Kouassi Brigitte',
                        date_naissance=date(1990, 5, 1))
        notification = Notification.objects.get(destinataire=self.perdant, type_notif='MATCH')
        self.assertIn('nom proche', notification.message)

    def test_petite_faute_sans_date_de_naissance_rien(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, numero_document='', nom_sur_document='KOUASSI BRIGITE')
        with self.executer_on_commit():
            creer_perte(self.perdant, numero_document='', nom_proprietaire='KOUASSI BRIGITTE',
                        date_naissance=date(1990, 5, 1))
        self.assertEqual(self.alertes(), 0)

    def test_piece_non_publiee_ne_declenche_rien(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, frais_payes=False)
        with self.executer_on_commit():
            creer_perte(self.perdant)
        self.assertEqual(self.alertes(), 0)
