"""
Lot technique : chiffrement des numéros, file d'envoi des SMS, purge des
données, identifiant de requête, processus de fond.
"""
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.db import connection
from django.utils import timezone

from base.chiffrement import PREFIXE, chiffrer, dechiffrer
from base.management.commands.purger_donnees import purger
from base.sms import ErreurEnvoiSMS
from document.matching import decouvertes_correspondantes
from document.models import DeclarationDecouverte, DeclarationPerte
from notification.models import EnvoiSMS
from notification.services import _sms_apres_commit, traiter_file_sms
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import DossierTestCase
from transaction.models.transaction import Transaction


def valeur_brute(table, colonne, pk):
    with connection.cursor() as curseur:
        curseur.execute(f'SELECT {colonne} FROM {table} WHERE id = %s', [pk])
        return curseur.fetchone()[0]


class ChiffrementTestCase(BaseTestCase):

    def test_aller_retour(self):
        self.assertTrue(chiffrer('CI-123').startswith(PREFIXE))
        self.assertEqual(dechiffrer(chiffrer('CI-123')), 'CI-123')
        self.assertEqual(dechiffrer('ancienne valeur en clair'), 'ancienne valeur en clair')

    def test_numero_chiffre_en_base_et_lisible_par_l_application(self):
        perte = creer_perte(creer_compte(), numero_document='CI 0092 482')
        brut = valeur_brute('document_declarationperte', 'numero_document', perte.pk)
        self.assertTrue(brut.startswith(PREFIXE))
        self.assertNotIn('0092', brut)
        self.assertEqual(DeclarationPerte.objects.get(pk=perte.pk).numero_document, 'CI 0092 482')
        # L'empreinte ne contient pas le numéro
        self.assertNotIn('0092482', perte.numero_normalise)
        self.assertEqual(len(perte.numero_normalise), 64)

    def test_rapprochement_par_empreinte(self):
        perte = creer_perte(creer_compte(), numero_document='CI-0092482', nom_proprietaire='Autre Nom')
        decouverte = creer_decouverte(creer_compte(), numero_document='ci 0092 482', nom_sur_document='Encore Autre')
        self.assertEqual([d.pk for d in decouvertes_correspondantes(perte)], [decouverte.pk])


class FileSMSTestCase(BaseTestCase):

    def test_echec_puis_relance(self):
        with mock.patch('notification.services.envoyer_sms', side_effect=ErreurEnvoiSMS('panne')) as envoyer:
            with self.captureOnCommitCallbacks(execute=True):
                _sms_apres_commit('+2250700000001', 'Bonjour')
            # Aucun envoi pendant la requête : la tâche de fond s'en charge
            envoyer.assert_not_called()
            self.assertEqual(traiter_file_sms(), 0)
        envoi = EnvoiSMS.objects.get()
        self.assertEqual((envoi.statut, envoi.tentatives), ('en_attente', 1))
        self.assertGreater(envoi.prochain_essai, timezone.now())

        EnvoiSMS.objects.update(prochain_essai=timezone.now() - timedelta(seconds=1))
        with mock.patch('notification.services.envoyer_sms') as envoyer:
            self.assertEqual(traiter_file_sms(), 1)
        envoyer.assert_called_once_with('+2250700000001', 'Bonjour')
        self.assertEqual(EnvoiSMS.objects.get().statut, 'envoye')
        # Le texte (codes DEP, RET) n'est pas gardé après l'envoi
        self.assertEqual(EnvoiSMS.objects.get().texte, '')

    def test_abandon_apres_plusieurs_echecs(self):
        with mock.patch('notification.services.envoyer_sms', side_effect=ErreurEnvoiSMS('panne')):
            with self.captureOnCommitCallbacks(execute=True):
                _sms_apres_commit('+2250700000001', 'Bonjour')
            for _ in range(7):
                EnvoiSMS.objects.update(prochain_essai=timezone.now() - timedelta(seconds=1))
                traiter_file_sms()
        self.assertEqual(EnvoiSMS.objects.get().statut, 'abandonne')

    def test_pas_de_sms_si_l_operation_est_annulee(self):
        from django.db import transaction
        with self.assertRaises(RuntimeError):
            with transaction.atomic():
                _sms_apres_commit('+2250700000001', 'Bonjour')
                raise RuntimeError
        self.assertFalse(EnvoiSMS.objects.exists())


class PurgeTestCase(DossierTestCase):

    def test_donnees_effacees_apres_la_duree(self):
        self.payer()
        Transaction.objects.update(statut='libere')
        Transaction.objects.update(updated_at=timezone.now() - timedelta(days=400))
        # Comme services.liberer (_cloturer_declarations)
        DeclarationPerte.objects.update(statut='cloture')
        DeclarationDecouverte.objects.update(statut='cloture')
        compteur = purger(timezone.now() - timedelta(days=365))
        self.assertEqual(compteur['pertes'], 1)
        perte = DeclarationPerte.objects.get()
        self.assertEqual((perte.numero_document, perte.numero_normalise, perte.date_naissance), ('', '', None))
        self.assertEqual(DeclarationDecouverte.objects.get().numero_document, '')
        # Les montants restent pour la comptabilité
        self.assertEqual(Transaction.objects.get().montant_recompense, 3000)

    def test_dossier_recent_garde(self):
        self.payer()
        Transaction.objects.update(statut='libere')
        self.assertEqual(purger(timezone.now() - timedelta(days=365))['pertes'], 0)


class IdentifiantRequeteTestCase(BaseTestCase):

    def test_en_tete_present_et_repris(self):
        reponse = self.client.get('/api/v1/document/types/')
        self.assertEqual(len(reponse['X-Request-ID']), 32)
        reponse = self.client.get('/api/v1/document/types/', HTTP_X_REQUEST_ID='abc-123')
        self.assertEqual(reponse['X-Request-ID'], 'abc-123')


class ProcessusDeFondTestCase(BaseTestCase):

    def test_un_passage(self):
        sortie = StringIO()
        call_command('lancer_taches', '--une-fois', stdout=sortie)
        self.assertIn('délais', sortie.getvalue())


class RapprochementTestCase(DossierTestCase):

    def test_aucun_ecart_apres_un_paiement_normal(self):
        from transaction.rapprochement import anomalies
        self.payer()
        self.assertEqual(anomalies(), [])

    def test_dossier_consigne_sans_paiement(self):
        from transaction.rapprochement import anomalies
        Transaction.objects.update(statut='en_sequestre')
        self.assertEqual([e['type'] for e in anomalies()], ['paye_sans_paiement'])

    def test_paiement_recu_non_applique(self):
        from transaction.models import ReferencePaiement
        from transaction.rapprochement import anomalies
        self.payer()
        Transaction.objects.update(statut='en_attente')
        self.assertIn('paiement_non_applique', [e['type'] for e in anomalies()])
        self.assertTrue(ReferencePaiement.objects.filter(statut='reussi').exists())
