"""
Audit avant production (octobre 2026, agents Axel, Léa, Ayo, Noam) : un test de
non-régression par point corrigé. Le paiement (webhook, Genius Pay, montants
reçus, rapprochement) est hors de ce lot.
"""
import shutil
import tempfile
from datetime import timedelta
from io import BytesIO, StringIO
from unittest import mock

from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from base.management.commands.purger_donnees import purger
from commissariat import services as guichet
from compte.models import CodeOTP, Compte, Consentement
from compte.otp import demander_code
from document.models import DeclarationDecouverte, DeclarationPerte
from notification.models import EnvoiSMS
from tests.base_testcase import BaseTestCase
from tests.feature.test_correctifs_audit import deposer
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction import pack
from transaction.models import Retrait
from transaction.models.transaction import Transaction

PROFIL = '/api/v1/compte/profil/'
RETRAITS = '/api/v1/transaction/retraits/'
RECHERCHE = '/api/v1/document/pertes/rechercher/'


def image(format_='PNG', taille=(4, 4), exif=None):
    tampon = BytesIO()
    options = {'exif': exif} if exif is not None else {}
    Image.new('RGB', taille, 'white').save(tampon, format=format_, **options)
    return tampon.getvalue()


class MediaTemporaireMixin:

    def setUp(self):
        super().setUp()
        dossier = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, dossier, True)
        reglage = override_settings(MEDIA_ROOT=dossier)
        reglage.enable()
        self.addCleanup(reglage.disable)


def donner_photos(compte, verifiee=False):
    compte.piece_identite_recto.save('recto.png', ContentFile(image()), save=False)
    compte.piece_identite_verso.save('verso.png', ContentFile(image()), save=False)
    compte.identite_verifiee = verifiee
    compte.save()
    return compte


# --- 1. Identité vérifiée qui survit à un changement -----------------------------------

class IdentiteVerifieeTestCase(MediaTemporaireMixin, BaseTestCase):

    def setUp(self):
        super().setUp()
        self.compte = donner_photos(creer_compte(first_name='Aya', last_name='Kouassi'), verifiee=True)
        self.client = self.client_pour(self.compte)

    def test_changer_le_nom_annule_la_verification(self):
        reponse = self.client.patch(PROFIL, {'last_name': 'Traoré'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertFalse(reponse.json()['identite_verifiee'])
        self.compte.refresh_from_db()
        self.assertFalse(self.compte.identite_verifiee)
        self.assertIsNone(self.compte.identite_verifiee_le)

    def test_nouvelle_photo_annule_la_verification(self):
        reponse = self.client.patch(PROFIL, {
            'piece_identite_recto': SimpleUploadedFile('autre.png', image(), content_type='image/png'),
        }, format='multipart')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertFalse(reponse.json()['identite_verifiee'])

    def test_autres_champs_sans_effet(self):
        reponse = self.client.patch(PROFIL, {'ville': 'Bouaké', 'first_name': 'Aya'}, format='json')
        self.assertTrue(reponse.json()['identite_verifiee'])


# --- 2. Retrait vers un autre numéro -------------------------------------------------

class RetraitAutreNumeroTestCase(DossierTestCase):
    AUTRE = '+2250511223344'

    def setUp(self):
        super().setUp()
        Transaction.objects.update(statut='libere')  # 2 500 FCFA disponibles
        Compte.objects.filter(pk=self.inventeur.pk).update(
            piece_identite_recto='pieces_identite/r.png', piece_identite_verso='pieces_identite/v.png')
        self.inventeur.refresh_from_db()

    def demander(self, **extra):
        return self.client_inventeur.post(RETRAITS, {
            'montant': '2000', 'operateur': 'wave', 'telephone': self.AUTRE, **extra}, format='json')

    def recevoir_code(self):
        with mock.patch('base.sms.envoyer_sms') as sms:
            reponse = self.client_inventeur.post(f'{RETRAITS}code/')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertIn('detail', reponse.json())
        sms.assert_called_once()
        self.assertEqual(sms.call_args.args[0], self.inventeur.telephone)
        return next(mot for mot in sms.call_args.args[1].replace('.', ' ').split() if mot.isdigit() and len(mot) == 6)

    def test_sans_code_refuse(self):
        reponse = self.demander()
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('code', reponse.json()['champs'])
        self.assertFalse(Retrait.objects.exists())

    def test_code_faux_refuse(self):
        self.recevoir_code()
        reponse = self.demander(code='000000')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('code', reponse.json()['champs'])
        self.assertEqual(CodeOTP.objects.get(usage='retrait').tentatives, 1)

    def test_bon_code_accepte_une_fois(self):
        code = self.recevoir_code()
        self.assertEqual(self.demander(code=code).status_code, 201)
        self.assertEqual(Retrait.objects.get().telephone, self.AUTRE)
        # Le code ne sert qu'une fois
        self.assertEqual(self.demander(montant='500', code=code).status_code, 400)

    def test_code_de_connexion_ne_vaut_pas_pour_un_retrait(self):
        code = demander_code(self.inventeur.telephone)
        self.assertEqual(self.demander(code=code).status_code, 400)

    def test_meme_numero_sans_code(self):
        reponse = self.client_inventeur.post(RETRAITS, {
            'montant': '2000', 'operateur': 'wave', 'telephone': self.inventeur.telephone}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)

    def test_limites_d_envoi(self):
        self.recevoir_code()
        with mock.patch('base.sms.envoyer_sms'):
            self.assertEqual(self.client_inventeur.post(f'{RETRAITS}code/').status_code, 429)

    def test_anonyme_refuse(self):
        self.assertEqual(APIClient().post(f'{RETRAITS}code/').status_code, 401)


# --- 3. Purge -------------------------------------------------------------------------

class PurgeProtegeeTestCase(MediaTemporaireMixin, DossierTestCase):

    def test_decouverte_encore_publiee_gardee(self):
        """Un dossier annulé ancien ne purge pas la pièce trouvée, toujours réclamable."""
        decouverte = DeclarationDecouverte.objects.get()
        decouverte.photo_document.save('recto.png', ContentFile(image()), save=True)
        DeclarationDecouverte.objects.update(statut='en_attente')
        Transaction.objects.update(active=False, updated_at=timezone.now() - timedelta(days=400))
        purger(timezone.now() - timedelta(days=365))
        decouverte.refresh_from_db()
        self.assertTrue(decouverte.photo_document)
        self.assertEqual(decouverte.numero_document, 'CI-998877')

    def test_perte_repartie_en_recherche_gardee(self):
        """Après un remboursement, la perte repart en recherche : elle n'est pas purgée."""
        Transaction.objects.update(statut='rembourse', updated_at=timezone.now() - timedelta(days=400))
        DeclarationPerte.objects.update(statut='en_recherche')
        purger(timezone.now() - timedelta(days=365))
        self.assertEqual(DeclarationPerte.objects.get().numero_document, 'CI-998877')

    def test_dossier_en_cours_garde_ses_declarations(self):
        """Une déclaration close mais utilisée par un dossier en cours n'est pas purgée."""
        DeclarationPerte.objects.update(statut='cloture', active=False, updated_at=timezone.now() - timedelta(days=400))
        purger(timezone.now() - timedelta(days=365))
        self.assertEqual(DeclarationPerte.objects.get().numero_document, 'CI-998877')

    def test_photos_d_identite_de_la_perte_supprimees(self):
        perte = creer_perte(creer_compte(), numero_document='CI-77')
        perte.piece_identite_recto.save('recto.png', ContentFile(image()), save=False)
        perte.piece_identite_verso.save('verso.png', ContentFile(image()), save=False)
        perte.save()
        noms = [perte.piece_identite_recto.name, perte.piece_identite_verso.name]
        self.assertTrue(all(default_storage.exists(nom) for nom in noms))
        DeclarationPerte.objects.filter(pk=perte.pk).update(
            statut='cloture', active=False, updated_at=timezone.now() - timedelta(days=400))
        self.assertEqual(purger(timezone.now() - timedelta(days=365))['pertes'], 1)
        perte.refresh_from_db()
        self.assertFalse(perte.piece_identite_recto or perte.piece_identite_verso)
        self.assertFalse(any(default_storage.exists(nom) for nom in noms))


class PurgeComptesInactifsTestCase(MediaTemporaireMixin, BaseTestCase):

    def test_photos_d_un_compte_inactif_sans_argent(self):
        compte = donner_photos(creer_compte(), verifiee=True)
        nom = compte.piece_identite_recto.name
        Compte.objects.filter(pk=compte.pk).update(last_login=timezone.now() - timedelta(days=400))
        self.assertEqual(purger(timezone.now() - timedelta(days=365))['comptes'], 1)
        compte.refresh_from_db()
        self.assertFalse(compte.piece_identite_recto or compte.piece_identite_verso)
        self.assertFalse(compte.identite_verifiee)
        self.assertFalse(default_storage.exists(nom))

    def test_compte_actif_garde(self):
        compte = donner_photos(creer_compte())
        Compte.objects.filter(pk=compte.pk).update(last_login=timezone.now() - timedelta(days=10))
        self.assertEqual(purger(timezone.now() - timedelta(days=365))['comptes'], 0)

    def test_compte_inactif_avec_solde_garde(self):
        compte = donner_photos(creer_compte())
        perdant = creer_compte()
        Transaction.objects.create(perdant=perdant, inventeur=compte, montant_recompense=5000,
                                   commission_klata=500, montant_inventeur=4000, statut='libere',
                                   statut_acces='accorde')
        Compte.objects.filter(pk=compte.pk).update(last_login=timezone.now() - timedelta(days=400))
        self.assertEqual(purger(timezone.now() - timedelta(days=365))['comptes'], 0)


# --- 4. Suppression du compte -----------------------------------------------------------

class SuppressionCompteTestCase(MediaTemporaireMixin, DossierTestCase):

    def test_refus_si_dossier_en_cours(self):
        reponse = self.client_perdant.delete(PROFIL)
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('dossier en cours', reponse.json()['erreur'])
        self.assertTrue(Compte.objects.get(pk=self.perdant.pk).is_active)

    def test_refus_si_solde(self):
        Transaction.objects.update(statut='libere')
        reponse = self.client_inventeur.delete(PROFIL)
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('solde', reponse.json()['erreur'])

    def test_refus_si_retrait_demande(self):
        Transaction.objects.update(statut='libere')
        Retrait.objects.create(inventeur=self.inventeur, montant=2500, operateur='wave',
                               telephone=self.inventeur.telephone)
        reponse = self.client_inventeur.delete(PROFIL)
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('retrait', reponse.json()['erreur'])

    def test_anonymisation(self):
        # Dossier terminé et retrait payé : l'historique doit survivre à la suppression
        Transaction.objects.update(statut='libere')
        DeclarationPerte.objects.update(statut='cloture')
        DeclarationDecouverte.objects.update(statut='cloture')
        retrait = Retrait.objects.create(inventeur=self.inventeur, montant=2500, operateur='wave',
                                         telephone=self.inventeur.telephone, statut='paye')
        compte = donner_photos(Compte.objects.get(pk=self.inventeur.pk), verifiee=True)
        Compte.objects.filter(pk=compte.pk).update(first_name='Aya', last_name='Kouassi', adresse='Cocody')
        photo = compte.piece_identite_recto.name
        ancien = compte.telephone
        refresh = str(RefreshToken.for_user(compte))

        reponse = self.client_inventeur.delete(PROFIL)
        self.assertEqual(reponse.status_code, 204, reponse.content)

        compte.refresh_from_db()
        self.assertFalse(compte.is_active)
        self.assertEqual((compte.first_name, compte.last_name, compte.adresse), ('', '', ''))
        self.assertNotEqual(compte.telephone, ancien)
        self.assertFalse(compte.telephone.startswith('+'))
        self.assertFalse(compte.piece_identite_recto)
        self.assertFalse(default_storage.exists(photo))
        # Jeton de rafraîchissement révoqué
        self.assertEqual(APIClient().post('/api/v1/compte/token/refresh/', {'refresh': refresh},
                                          format='json').status_code, 401)
        # Historique financier intact, rattaché au compte anonymisé
        retrait.refresh_from_db()
        self.assertEqual((retrait.inventeur_id, retrait.montant, retrait.statut), (compte.pk, 2500, 'paye'))
        self.assertEqual(Transaction.objects.get().inventeur_id, compte.pk)
        # Le numéro libéré peut créer un nouveau compte
        self.assertFalse(Compte.objects.filter(telephone=ancien).exists())

    def test_numero_anonyme_ne_recoit_aucun_sms(self):
        from notification.services import notifier
        Transaction.objects.update(statut='libere')
        DeclarationDecouverte.objects.update(statut='cloture')
        Retrait.objects.create(inventeur=self.inventeur, montant=2500, operateur='wave',
                               telephone=self.inventeur.telephone, statut='paye')
        self.assertEqual(self.client_inventeur.delete(PROFIL).status_code, 204)
        EnvoiSMS.objects.all().delete()
        notifier(Compte.objects.get(pk=self.inventeur.pk), 'PAIEMENT', 'Titre', 'Message')
        self.assertFalse(EnvoiSMS.objects.exists())


# --- 5. Consentement -------------------------------------------------------------------

@override_settings(CGU_VERSION='2026-10')
class ConsentementTestCase(BaseTestCase):

    def setUp(self):
        self.compte = creer_compte()
        self.client = self.client_pour(self.compte)

    def test_enregistre_et_expose_dans_le_profil(self):
        profil = self.client.get(PROFIL).json()
        self.assertEqual((profil['cgu_version'], profil['cgu_acceptees_le'], profil['cgu_version_courante']),
                         (None, None, '2026-10'))
        reponse = self.client.post('/api/v1/compte/consentement/', {'version': '2026-10'}, format='json',
                                   REMOTE_ADDR='196.47.12.34')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        consentement = Consentement.objects.get()
        self.assertEqual((consentement.compte, consentement.version), (self.compte, '2026-10'))
        # Adresse tronquée au réseau /24
        self.assertEqual(consentement.adresse_ip, '196.47.12.0')
        profil = self.client.get(PROFIL).json()
        self.assertEqual(profil['cgu_version'], '2026-10')
        self.assertIsNotNone(profil['cgu_acceptees_le'])

    def test_nouvelle_version_a_redemander(self):
        Consentement.objects.create(compte=self.compte, version='2026-10')
        with override_settings(CGU_VERSION='2027-01'):
            profil = self.client.get(PROFIL).json()
            self.assertNotEqual(profil['cgu_version'], profil['cgu_version_courante'])
            self.assertEqual(self.client.post('/api/v1/compte/consentement/', {'version': '2026-10'},
                                              format='json').status_code, 400)

    def test_anonyme_refuse(self):
        self.assertEqual(APIClient().post('/api/v1/compte/consentement/', {'version': '2026-10'},
                                          format='json').status_code, 401)


# --- 6. SMS hors de la requête -----------------------------------------------------------

class SMSHorsRequeteTestCase(DossierTestCase):

    def test_notification_mise_en_file_puis_envoyee_par_la_tache(self):
        EnvoiSMS.objects.all().delete()
        with mock.patch('notification.services.envoyer_sms') as sms:
            with self.executer_on_commit():
                reponse = self.client_perdant.post(f'{self.url}initier_sequestre/')
            self.assertEqual(reponse.status_code, 200)
            with self.executer_on_commit():
                self.webhook()
            sms.assert_not_called()
            self.assertTrue(EnvoiSMS.objects.filter(statut='en_attente').exists())
            call_command('lancer_taches', '--une-fois', stdout=StringIO())
        self.assertTrue(sms.called)
        self.assertFalse(EnvoiSMS.objects.filter(statut='en_attente').exists())
        self.assertFalse(EnvoiSMS.objects.exclude(texte='').exists())


# --- 7. SMS et journaux ----------------------------------------------------------------

class JournauxSansSecretsTestCase(BaseTestCase):

    def test_masquage(self):
        from base.sms import masquer_codes, masquer_telephone
        self.assertEqual(masquer_telephone('+2250700000044'), '+225 07••••••44')
        self.assertEqual(masquer_codes('Code RET-482913, OTP 123456'), 'Code RET-••••••, OTP ••••••')

    @override_settings(SMS_BACKEND='console')
    def test_otp_absent_des_journaux(self):
        with self.assertLogs('klata.sms', 'INFO') as journaux:
            self.assertEqual(APIClient().post('/api/v1/compte/otp/envoyer/', {
                'telephone': '+2250700000044', 'parcours': 'inscription',
            }, format='json').status_code, 200)
        texte = '\n'.join(journaux.output)
        self.assertNotIn('0700000044', texte)
        self.assertNotRegex(texte, r'\d{6}')
        self.assertIn('+225 07••••••44', texte)

    def test_code_inconnu_au_guichet_journalise_par_empreinte(self):
        agent = creer_agent()
        with self.assertLogs('klata.guichet', 'WARNING') as journaux:
            self.assertEqual(deposer(self.client_guichet(agent), 'DEP-482913').status_code, 400)
        self.assertNotIn('482913', '\n'.join(journaux.output))

    def test_console_interdit_en_production(self):
        from klata.settings import verifier_config_production
        with self.assertRaisesMessage(ImproperlyConfigured, 'SMS_BACKEND=console'):
            verifier_config_production({**ENV_PRODUCTION, 'SMS_BACKEND': 'console'})
        with self.assertRaisesMessage(ImproperlyConfigured, 'SMS_BACKEND=console'):
            verifier_config_production({k: v for k, v in ENV_PRODUCTION.items() if k != 'SMS_BACKEND'})


# --- 8. Code de retrait d'un autre poste ----------------------------------------------------

class CodeRetraitAutrePosteTestCase(DossierTestCase):

    def test_meme_reponse_qu_un_code_inconnu(self):
        self.payer()
        self.assertEqual(deposer(self.client_guichet(creer_agent('ABJ-01')),
                                 self.transaction.code_depot).status_code, 201)
        autre = creer_agent('ABJ-02')
        cache.delete(guichet._cle_echecs(autre))
        with self.assertRaises(guichet.ErreurMetier) as erreur:
            guichet.ouvrir_restitution(autre, self.transaction.code_retrait)
        self.assertEqual(str(erreur.exception), guichet.MESSAGE_RET_INCONNU)
        # Compté comme un code inconnu : il rapproche l'agent du blocage
        self.assertEqual(cache.get(guichet._cle_echecs(autre)), 1)


# --- 9. Photos : EXIF et taille ----------------------------------------------------------

class PhotosTestCase(MediaTemporaireMixin, BaseTestCase):

    def setUp(self):
        super().setUp()
        self.compte = creer_compte()
        self.client = self.client_pour(self.compte)

    def jpeg_avec_gps(self):
        exif = Image.Exif()
        exif[0x0112] = 6  # Orientation : à tourner de 90°
        exif[0x8825] = {2: (5.0, 20.0, 0.0), 4: (4.0, 1.0, 0.0)}  # GPSInfo
        return image('JPEG', taille=(40, 20), exif=exif.tobytes())

    def test_exif_retire_et_orientation_appliquee(self):
        donnees = self.jpeg_avec_gps()
        self.assertIn(0x8825, Image.open(BytesIO(donnees)).getexif())
        reponse = self.client.patch(PROFIL, {
            'piece_identite_recto': SimpleUploadedFile('cni.jpg', donnees, content_type='image/jpeg'),
        }, format='multipart')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.compte.refresh_from_db()
        with self.compte.piece_identite_recto.open('rb') as fichier:
            stockee = Image.open(BytesIO(fichier.read()))
        self.assertEqual(len(stockee.getexif()), 0)
        # Orientation appliquée aux pixels : 40 x 20 tournée devient 20 x 40
        self.assertEqual(stockee.size, (20, 40))

    @override_settings(MAX_UPLOAD_IMAGE_MPX=1)
    def test_image_trop_grande_refusee(self):
        reponse = self.client.patch(PROFIL, {
            'piece_identite_recto': SimpleUploadedFile('cni.png', image(taille=(1200, 1000)),
                                                       content_type='image/png'),
        }, format='multipart')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('millions de pixels', reponse.json()['erreur'])
        self.compte.refresh_from_db()
        self.assertFalse(self.compte.piece_identite_recto)


# --- 10 et 11. Proxys et chemin de l'administration en production --------------------------

ENV_PRODUCTION = {
    'PAIEMENT_MODE': 'jeko', 'JEKO_API_KEY': 'x', 'JEKO_API_KEY_ID': 'x', 'JEKO_STORE_ID': 'x',
    'JEKO_WEBHOOK_SECRET': 'x', 'SITE_URL': 'https://klata.ci', 'REDIS_URL': 'redis://localhost:6379/0',
    'CHIFFREMENT_CLES': 'x', 'SMS_BACKEND': 'africastalking', 'NUM_PROXIES': '1', 'ADMIN_URL': 'gestion-k7q2/',
    'MEDIA_ROOT': '/srv/klata/fichiers',
}


class ConfigurationProductionTestCase(BaseTestCase):

    def test_configuration_complete_acceptee(self):
        from klata.settings import verifier_config_production
        verifier_config_production(ENV_PRODUCTION)
        verifier_config_production({**ENV_PRODUCTION, 'NUM_PROXIES': '0'})

    def test_num_proxies_obligatoire(self):
        from klata.settings import verifier_config_production
        sans = {k: v for k, v in ENV_PRODUCTION.items() if k != 'NUM_PROXIES'}
        with self.assertRaisesMessage(ImproperlyConfigured, 'NUM_PROXIES'):
            verifier_config_production(sans)

    def test_admin_url_obligatoire_et_differente(self):
        from klata.settings import verifier_config_production
        for valeur in (None, 'admin/', '/admin', ''):
            environ = {k: v for k, v in ENV_PRODUCTION.items() if k != 'ADMIN_URL'}
            if valeur is not None:
                environ['ADMIN_URL'] = valeur
            with self.subTest(valeur=valeur), self.assertRaisesMessage(ImproperlyConfigured, 'ADMIN_URL'):
                verifier_config_production(environ)


# --- 12. Recherche publique ---------------------------------------------------------------

class RechercheAnonymeTestCase(BaseTestCase):

    def setUp(self):
        creer_decouverte(creer_compte(), nom_sur_document='Kouame Konan Yao', numero_document='')

    def test_exacte_sans_date_ni_lieu(self):
        reponse = APIClient().post(RECHERCHE, {'nom_proprietaire': 'Kouame Konan Yao', 'type_document': 'cni'},
                                   format='json').json()
        self.assertTrue(reponse['correspondance'])
        self.assertEqual(set(reponse['resultats'][0]), {'id', 'type_document'})

    def test_pas_de_recherche_approchante(self):
        corps = {'nom_proprietaire': 'Konan Kouamee Yao', 'type_document': 'cni'}
        self.assertEqual(APIClient().post(RECHERCHE, corps, format='json').json()['resultats'], [])
        connecte = self.client_pour(creer_compte()).post(RECHERCHE, corps, format='json').json()
        self.assertTrue(connecte['resultats'][0]['approchant'])

    def test_jeton_invalide_traite_comme_anonyme(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION='Bearer jeton-invalide')
        reponse = client.post(RECHERCHE, {'nom_proprietaire': 'Kouame Konan Yao', 'type_document': 'cni'},
                              format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(set(reponse.json()['resultats'][0]), {'id', 'type_document'})


# --- 13. Divers ------------------------------------------------------------------------------

class DeconnexionAutreTitulaireTestCase(BaseTestCase):

    def test_jeton_d_un_autre_refuse(self):
        victime = creer_compte()
        jeton_victime = str(RefreshToken.for_user(victime))
        reponse = self.client_pour(creer_compte()).post('/api/v1/compte/deconnexion/', {'refresh': jeton_victime},
                                                         format='json')
        self.assertEqual(reponse.status_code, 400)
        # Le jeton de la victime fonctionne toujours
        self.assertEqual(APIClient().post('/api/v1/compte/token/refresh/', {'refresh': jeton_victime},
                                          format='json').status_code, 200)


class PackMessagesUniformesTestCase(DossierTestCase):

    def test_dossiers_d_autrui_introuvables(self):
        ids = [self.transaction.pk]
        for i in range(2):
            decouverte = creer_decouverte(self.inventeur, numero_document=f'CI-P{i}')
            perte = creer_perte(self.perdant, numero_document=f'CI-P{i}')
            dossier = self.client_perdant.post('/api/v1/transaction/transactions/reclamer/', {
                'decouverte': decouverte.pk, 'declaration_perte': perte.pk}, format='json').json()
            ids.append(dossier['id'])
        with self.assertRaisesMessage(pack.ErreurPack, 'Dossier introuvable.'):
            pack.creer_lot(creer_compte(), ids)
        with self.assertRaisesMessage(pack.ErreurPack, 'Dossier introuvable.'):
            pack.creer_lot(self.perdant, ids[:2] + [999999])


class EmpreinteCleTestCase(BaseTestCase):

    def test_cle_separee_avec_repli(self):
        from base.chiffrement import _cles, empreinte
        avant = empreinte('CI998877')
        # Même valeur que la première clé de chiffrement : mêmes empreintes (migration sans recalcul)
        with override_settings(EMPREINTE_CLE=_cles()[0]):
            self.assertEqual(empreinte('CI998877'), avant)
        with override_settings(EMPREINTE_CLE='une-autre-cle'):
            self.assertNotEqual(empreinte('CI998877'), avant)
        # Rotation des clés de chiffrement : l'empreinte ne bouge pas si EMPREINTE_CLE est fixée
        with override_settings(EMPREINTE_CLE='cle-fixe'):
            fixe = empreinte('CI998877')
            with override_settings(CHIFFREMENT_CLES='bm91dmVsbGUtY2xlLWRlLTMyLW9jdGV0cy1wb3VyLXRlc3Q='):
                self.assertEqual(empreinte('CI998877'), fixe)


# --- 14. Santé -------------------------------------------------------------------------------

class SanteTestCase(BaseTestCase):
    URL = '/api/v1/sante/'

    def test_degrade_sans_taches(self):
        reponse = APIClient().get(self.URL)
        self.assertEqual(reponse.status_code, 503)
        self.assertEqual(reponse.json(), {'statut': 'degrade', 'base': True,
                                          'taches': {'derniere_execution': None, 'en_retard': True}})

    def test_ok_apres_un_tour_de_taches(self):
        call_command('lancer_taches', '--une-fois', stdout=StringIO())
        reponse = APIClient().get(self.URL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        corps = reponse.json()
        self.assertEqual((corps['statut'], corps['base'], corps['taches']['en_retard']), ('ok', True, False))
        self.assertIsNotNone(corps['taches']['derniere_execution'])

    @override_settings(SANTE_TACHES_RETARD_MINUTES=10)
    def test_taches_en_retard(self):
        from base.models import Battement
        Battement.objects.create(nom='lancer_taches', derniere_execution=timezone.now() - timedelta(minutes=11))
        reponse = APIClient().get(self.URL)
        self.assertEqual(reponse.status_code, 503)
        self.assertTrue(reponse.json()['taches']['en_retard'])

    def test_base_injoignable(self):
        from base.models import Battement
        Battement.objects.create(nom='lancer_taches', derniere_execution=timezone.now())
        with mock.patch('api.sante.connection') as connexion:
            connexion.cursor.side_effect = Exception('base arrêtée')
            reponse = APIClient().get(self.URL)
        self.assertEqual(reponse.status_code, 503)
        self.assertFalse(reponse.json()['base'])
