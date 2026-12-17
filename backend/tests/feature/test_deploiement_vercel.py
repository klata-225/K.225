"""
Hébergement sans disque ni processus permanent (Vercel, offre gratuite) :
- STOCKAGE_FICHIERS=base : fichiers envoyés gardés dans la base, toujours servis
  par lien signé seulement ;
- POST /api/v1/taches/ : passage des tâches de fond déclenché de l'extérieur ;
- DATABASE_URL : base PostgreSQL décrite par une adresse.
"""
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage, default_storage
from django.core.management import call_command
from django.test import Client, override_settings
from django.utils import timezone

from api.taches import VERROU
from base import fichiers
from base.models import Battement, FichierStocke
from base.management.commands.lancer_taches import PROCESSUS_PURGE, purge_due
from tests.base_testcase import BaseTestCase
from tests.feature.test_correctifs_audit_octobre import MediaTemporaireMixin
from tests.feature.test_correctifs_audit_production import ENV_PRODUCTION, image
from tests.feature.test_fichiers_prives import VueFichierPriveTestCase
from tests.support.factories import creer_compte, creer_perte

STOCKAGE_BASE = {
    'default': {'BACKEND': 'base.stockage_base.StockageBase'},
    'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'},
}
SECRET = 's' * 40
TACHES = '/api/v1/taches/'


@override_settings(STORAGES=STOCKAGE_BASE)
class VueFichierPriveEnBaseTestCase(VueFichierPriveTestCase):
    """Les mêmes garanties que sur disque, avec les fichiers dans la base."""

    def test_lien_valide(self):
        self.assertNotIsInstance(default_storage, FileSystemStorage)
        reponse = self.lire(fichiers.chemin_lien(self.nom))
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.content, self.contenu)
        self.assertEqual(reponse['Content-Type'], 'image/png')
        self.assertEqual(reponse['Content-Disposition'], 'inline')
        self.assertEqual(reponse['X-Content-Type-Options'], 'nosniff')
        self.assertTrue(reponse['Cache-Control'].startswith('private, max-age='))

    def test_traversee_refusee(self):
        # Même signé (par erreur), un nom hors du stockage n'est jamais servi
        FichierStocke.objects.create(nom='../hors.txt', contenu=b'secret', taille=6)
        for nom in ('../hors.txt', 'pieces_identite/../../hors.txt', '/etc/passwd', '.', 'pieces_identite', ''):
            with self.subTest(nom=nom):
                self.assertIntrouvable(lien_brut(nom))

    @override_settings(FICHIERS_X_ACCEL_PREFIX='/fichiers-prives/')
    def test_x_accel_redirect(self):
        # Pas de nginx devant une fonction Vercel : le préfixe est sans effet, Django envoie le fichier
        reponse = self.lire(fichiers.chemin_lien(self.nom))
        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn('X-Accel-Redirect', reponse)
        self.assertEqual(reponse.content, self.contenu)


def lien_brut(nom):
    """Lien signé même pour un nom vide (chemin_lien le signe tel quel)."""
    from django.core import signing
    return f"/api/v1/fichiers/{signing.dumps({'f': nom, 'e': 2**40}, salt=fichiers.SEL, compress=False)}/"


@override_settings(STORAGES=STOCKAGE_BASE)
class StockageBaseTestCase(BaseTestCase):

    def test_enregistrer_lire_supprimer(self):
        contenu = image(taille=(6, 6))
        nom = default_storage.save('pieces_trouvees/x.png', ContentFile(contenu))
        self.assertTrue(default_storage.exists(nom))
        self.assertEqual(default_storage.size(nom), len(contenu))
        with default_storage.open(nom) as source:
            self.assertEqual(source.read(), contenu)
        # Même nom une seconde fois : un nom libre est choisi, rien n'est écrasé
        autre = default_storage.save('pieces_trouvees/x.png', ContentFile(b'autre'))
        self.assertNotEqual(autre, nom)
        self.assertTrue(default_storage.url(nom).startswith('/api/v1/fichiers/'))
        default_storage.delete(nom)
        self.assertFalse(default_storage.exists(nom))
        with self.assertRaises(FileNotFoundError):
            default_storage.open(nom)

    def test_nom_dangereux_refuse(self):
        for nom in ('../x.png', '/etc/x.png', 'a/../../x.png'):
            with self.subTest(nom=nom), self.assertRaises(Exception):
                default_storage.save(nom, ContentFile(b'x'))
        self.assertFalse(FichierStocke.objects.exists())

    def test_champ_image_du_modele(self):
        perte = creer_perte(creer_compte())
        perte.piece_identite_recto.save('recto.png', ContentFile(image()), save=True)
        perte.refresh_from_db()
        self.assertTrue(FichierStocke.objects.filter(nom=perte.piece_identite_recto.name).exists())
        with perte.piece_identite_recto.open('rb') as source:
            self.assertEqual(source.read(), image())
        perte.piece_identite_recto.delete(save=False)
        self.assertFalse(FichierStocke.objects.exists())


class ExporterFichiersTestCase(MediaTemporaireMixin, BaseTestCase):

    def test_copie_vers_le_disque(self):
        FichierStocke.objects.create(nom='pieces_identite/a.png', contenu=b'abc', taille=3)
        FichierStocke.objects.create(nom='../hors.png', contenu=b'x', taille=1)
        sortie = StringIO()
        call_command('exporter_fichiers', stdout=sortie)
        self.assertIn('1 fichier(s) copié(s), 1 ignoré(s)', sortie.getvalue())
        with fichiers.StockagePrive().open('pieces_identite/a.png') as source:
            self.assertEqual(source.read(), b'abc')
        # Relancée, la commande ne recopie rien
        sortie = StringIO()
        call_command('exporter_fichiers', stdout=sortie)
        self.assertIn('0 fichier(s) copié(s), 2 ignoré(s)', sortie.getvalue())


class DeclencheurTachesTestCase(BaseTestCase):

    def setUp(self):
        super().setUp()
        cache.clear()

    def appeler(self, secret=SECRET):
        entetes = {'HTTP_AUTHORIZATION': f'Bearer {secret}'} if secret is not None else {}
        return Client().post(TACHES, **entetes)

    def test_absente_sans_secret(self):
        with override_settings(TACHES_SECRET=''):
            self.assertEqual(self.appeler().status_code, 404)

    @override_settings(TACHES_SECRET=SECRET)
    def test_mauvais_secret(self):
        self.assertEqual(self.appeler('mauvais').status_code, 403)
        self.assertEqual(self.appeler(None).status_code, 403)
        self.assertEqual(Client().get(TACHES, HTTP_AUTHORIZATION=f'Bearer {SECRET}').status_code, 405)
        self.assertFalse(Battement.objects.exists())

    @override_settings(TACHES_SECRET=SECRET)
    def test_passage_complet_puis_purge_une_fois_par_jour(self):
        with mock.patch('base.management.commands.lancer_taches.purger', return_value={'dossiers': 0}) as purge:
            reponse = self.appeler()
            self.assertEqual(reponse.status_code, 200, reponse.content)
            corps = reponse.json()
            self.assertEqual(corps['statut'], 'ok')
            self.assertIn('delais', corps['resultat'])
            self.assertEqual(corps['resultat']['purge'], {'dossiers': 0})
            # Battement : la route de santé voit les tâches tourner
            self.assertTrue(Battement.objects.filter(nom='lancer_taches').exists())
            # Second appel le même jour : pas de seconde purge
            self.assertEqual(self.appeler().json()['resultat']['purge'], None)
            self.assertEqual(purge.call_count, 1)
        self.assertFalse(cache.get(VERROU))

    @override_settings(TACHES_SECRET=SECRET)
    def test_un_seul_passage_a_la_fois(self):
        cache.add(VERROU, 1, timeout=60)
        self.assertEqual(self.appeler().status_code, 409)

    @override_settings(TACHES_SECRET=SECRET)
    def test_erreur_journalisee_et_verrou_libere(self):
        with mock.patch('api.taches.passage_planifie', side_effect=RuntimeError('panne')), \
                self.assertLogs('klata.taches', level='ERROR'):
            self.assertEqual(self.appeler().status_code, 500)
        self.assertFalse(cache.get(VERROU))

    def test_purge_due(self):
        self.assertTrue(purge_due())
        maintenant = timezone.now()
        Battement.objects.create(nom=PROCESSUS_PURGE, derniere_execution=maintenant - timedelta(hours=23))
        self.assertFalse(purge_due(maintenant))
        self.assertTrue(purge_due(maintenant + timedelta(hours=2)))


class ConfigurationVercelTestCase(BaseTestCase):

    def test_adresse_de_base(self):
        from klata.settings import base_depuis_url
        reglage = base_depuis_url(
            'postgresql://neondb_owner:mot%40passe@ep-abc-pooler.eu-central-1.aws.neon.tech/neondb'
            '?sslmode=require&channel_binding=require', conn_max_age=0)
        self.assertEqual(reglage['ENGINE'], 'django.db.backends.postgresql')
        self.assertEqual(reglage['NAME'], 'neondb')
        self.assertEqual(reglage['USER'], 'neondb_owner')
        self.assertEqual(reglage['PASSWORD'], 'mot@passe')
        self.assertEqual(reglage['HOST'], 'ep-abc-pooler.eu-central-1.aws.neon.tech')
        self.assertEqual(reglage['PORT'], '5432')
        self.assertEqual(reglage['CONN_MAX_AGE'], 0)
        self.assertEqual(reglage['OPTIONS'], {'sslmode': 'require', 'channel_binding': 'require'})
        self.assertTrue(reglage['DISABLE_SERVER_SIDE_CURSORS'])
        direct = base_depuis_url('postgres://u:p@hote:6543/b')
        self.assertEqual(direct['PORT'], '6543')
        self.assertNotIn('DISABLE_SERVER_SIDE_CURSORS', direct)
        with self.assertRaisesMessage(ImproperlyConfigured, 'DATABASE_URL'):
            base_depuis_url('mysql://u:p@hote/b')

    def test_production_avec_fichiers_en_base(self):
        from klata.settings import verifier_config_production
        sans_media = {k: v for k, v in ENV_PRODUCTION.items() if k != 'MEDIA_ROOT'}
        verifier_config_production({**sans_media, 'STOCKAGE_FICHIERS': 'base', 'TACHES_SECRET': SECRET})
        with self.assertRaisesMessage(ImproperlyConfigured, 'MEDIA_ROOT'):
            verifier_config_production(sans_media)
        with self.assertRaisesMessage(ImproperlyConfigured, 'TACHES_SECRET'):
            verifier_config_production({**ENV_PRODUCTION, 'TACHES_SECRET': 'court'})


class DemonstrationPriveeTestCase(BaseTestCase):
    """DEMO_NUMEROS : sans fournisseur SMS, seuls les numéros listés reçoivent un code, affiché à l'écran."""

    ENVOYER = '/api/v1/compte/otp/envoyer/'
    VERIFIER = '/api/v1/compte/otp/verifier/'

    def setUp(self):
        super().setUp()
        cache.clear()

    def envoyer(self, telephone, parcours='inscription'):
        return Client().post(self.ENVOYER, {'telephone': telephone, 'parcours': parcours},
                             content_type='application/json')

    @override_settings(DEMO_NUMEROS=['0700000101', '+225 07 00 00 01 02'], EXPOSE_OTP=False)
    def test_numero_autorise_recoit_le_code_a_l_ecran(self):
        reponse = self.envoyer('+2250700000101')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        code = reponse.json()['otp']
        verification = Client().post(self.VERIFIER, {'telephone': '+2250700000101', 'otp_code': code,
                                                     'parcours': 'inscription'}, content_type='application/json')
        self.assertEqual(verification.status_code, 200, verification.content)
        self.assertIn('access', verification.json())
        self.assertIn('otp', self.envoyer('+225 07 00 00 01 02').json())

    @override_settings(DEMO_NUMEROS=['0700000101'], EXPOSE_OTP=False)
    def test_autre_numero_refuse_sans_code(self):
        from compte.models import CodeOTP
        reponse = self.envoyer('+2250700000001')
        self.assertEqual(reponse.status_code, 403)
        self.assertIn('démonstration privée', reponse.json()['erreur'])
        self.assertNotIn('otp', reponse.json())
        self.assertFalse(CodeOTP.objects.filter(telephone='+2250700000001').exists())

    @override_settings(DEMO_NUMEROS=[], EXPOSE_OTP=False)
    def test_hors_demonstration_jamais_de_code_a_l_ecran(self):
        reponse = self.envoyer('+2250700000001')
        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn('otp', reponse.json())

    def test_production_sms_console_permis_seulement_en_demonstration(self):
        from klata.settings import verifier_config_production
        console = {**ENV_PRODUCTION, 'SMS_BACKEND': 'console'}
        with self.assertRaisesMessage(ImproperlyConfigured, 'SMS_BACKEND'):
            verifier_config_production(console)
        verifier_config_production({**console, 'DEMO_NUMEROS': '0700000101'})
