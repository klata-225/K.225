"""
Durée de conservation (loi n° 2013-450) : la purge efface tout ce qui identifie la
personne, et une déclaration de perte restée sans suite est close puis effacée
après PERTE_DUREE_MAX_JOURS, le déclarant étant prévenu avant.
"""
from datetime import timedelta

from django.test import override_settings
from django.utils import timezone

from base.management.commands.purger_donnees import purger
from document.models import DeclarationDecouverte, DeclarationPerte
from notification.models import EnvoiSMS, Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import DossierTestCase
from transaction import services
from transaction.models.transaction import Transaction


def vieillir(perte, jours):
    DeclarationPerte.objects.filter(pk=perte.pk).update(created_at=timezone.now() - timedelta(days=jours))


class PurgeCompleteTestCase(DossierTestCase):

    def test_nom_et_telephone_effaces_montants_gardes(self):
        self.payer()
        Transaction.objects.update(statut='libere', updated_at=timezone.now() - timedelta(days=400))
        DeclarationPerte.objects.update(statut='cloture', telephone_contact='+2250700000001',
                                        description_perte='Sac noir')
        DeclarationDecouverte.objects.update(statut='cloture', description='Devant la pharmacie')
        purger(timezone.now() - timedelta(days=365))

        perte = DeclarationPerte.objects.get()
        self.assertEqual((perte.nom_proprietaire, perte.nom_normalise, perte.telephone_contact,
                          perte.numero_document, perte.description_perte), ('', '', '', '', ''))
        decouverte = DeclarationDecouverte.objects.get()
        self.assertEqual((decouverte.nom_sur_document, decouverte.numero_document, decouverte.description),
                         ('', '', ''))
        # Ce qui sert aux comptes et aux statistiques reste
        self.assertEqual(Transaction.objects.get().montant_recompense, 3000)
        self.assertEqual((perte.lieu_perte, perte.type_document.nom), ('Plateau', 'CNI'))


@override_settings(PERTE_DUREE_MAX_JOURS=365, PERTE_AVERTISSEMENT_JOURS=15)
class PerteSansSuiteTestCase(BaseTestCase):

    def test_perte_recente_gardee(self):
        perte = creer_perte(creer_compte())
        vieillir(perte, 300)
        self.assertEqual(services.traiter_pertes_sans_suite(), (0, 0))
        perte.refresh_from_db()
        self.assertEqual((perte.statut, perte.numero_document), ('en_recherche', 'CI-998877'))

    def test_avertie_puis_close_et_effacee(self):
        perdant = creer_compte()
        perte = creer_perte(perdant)
        vieillir(perte, 351)

        # Avertissement : une seule fois, la déclaration reste ouverte
        self.assertEqual(services.traiter_pertes_sans_suite(), (1, 0))
        self.assertEqual(services.traiter_pertes_sans_suite(), (0, 0))
        self.assertTrue(Notification.objects.filter(destinataire=perdant,
                                                    titre="Votre déclaration de perte va être close").exists())
        perte.refresh_from_db()
        self.assertEqual(perte.statut, 'en_recherche')

        # Pas avant la fin du préavis
        self.assertEqual(services.traiter_pertes_sans_suite(timezone.now() + timedelta(days=14)), (0, 0))

        # Préavis écoulé : close et effacée
        self.assertEqual(services.traiter_pertes_sans_suite(timezone.now() + timedelta(days=16)), (0, 1))
        perte.refresh_from_db()
        self.assertEqual((perte.statut, perte.nom_proprietaire, perte.numero_document), ('cloture', '', ''))

    def test_declaration_sans_compte_prevenue_par_sms(self):
        perte = creer_perte(None, telephone_contact='+2250700000002')
        vieillir(perte, 400)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(services.traiter_pertes_sans_suite(), (1, 0))
        sms = EnvoiSMS.objects.get(telephone='+2250700000002')
        self.assertIn('déclarez-la à nouveau', sms.texte)
        # Même très ancienne, elle garde ses 15 jours de préavis
        self.assertEqual(services.traiter_pertes_sans_suite(timezone.now() + timedelta(days=1)), (0, 0))


@override_settings(PERTE_DUREE_MAX_JOURS=365, PERTE_AVERTISSEMENT_JOURS=15)
class PerteAvecDossierTestCase(DossierTestCase):

    def test_dossier_en_cours_garde_la_perte(self):
        # La perte du scénario est réclamée, accès accordé : jamais close
        vieillir(DeclarationPerte.objects.get(), 400)
        self.assertEqual(services.traiter_pertes_sans_suite(), (0, 0))
        self.assertEqual(DeclarationPerte.objects.get().numero_document, 'CI-998877')

    def test_decouverte_non_touchee(self):
        perte = creer_perte(creer_compte())
        creer_decouverte(creer_compte())
        vieillir(perte, 400)
        services.traiter_pertes_sans_suite()
        services.traiter_pertes_sans_suite(timezone.now() + timedelta(days=16))
        # Seules les déclarations de perte sont concernées
        self.assertTrue(DeclarationDecouverte.objects.exclude(numero_document='').exists())
