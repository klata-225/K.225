"""
Non-régression des défauts relevés par l'audit d'octobre 2026.
"""
import shutil
import tempfile
from datetime import timedelta
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.test import override_settings
from django.utils import timezone
from PIL import Image, ImageStat

from base.management.commands.purger_donnees import purger
from commissariat.models import Depot
from document.apercu import nom_apercu
from document.models import DeclarationDecouverte
from localisation.models import JourFerie
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.fichiers import fichier_du_lien
from tests.support.scenarios import DossierTestCase, creer_agent
from transaction.models.transaction import Transaction

URL = '/api/v1/transaction/transactions/'
URL_PERTES = '/api/v1/document/pertes/'
URL_DECOUVERTES = '/api/v1/document/decouvertes/'
MESSAGE_NOM = "Indiquez le nom et au moins un prénom, tels qu'ils figurent sur la pièce."


def damier(largeur=1200, hauteur=760, case=2):
    """Image très contrastée, à petits motifs : comme des caractères fins sur une carte."""
    image = Image.new('L', (largeur, hauteur), 255)
    pixels = image.load()
    for x in range(largeur):
        for y in range(hauteur):
            if (x // case + y // case) % 2:
                pixels[x, y] = 0
    tampon = BytesIO()
    image.convert('RGB').save(tampon, format='PNG')
    return tampon.getvalue()


class MediaTemporaireMixin:
    """Les photos des tests vont dans un dossier jetable, pas dans media/."""

    def setUp(self):
        dossier = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, dossier, True)
        reglage = override_settings(MEDIA_ROOT=dossier)
        reglage.enable()
        self.addCleanup(reglage.disable)
        super().setUp()


class MasquageAvantPaiementTestCase(MediaTemporaireMixin, DossierTestCase):
    """Avant paiement, le propriétaire voit un aperçu flouté et la fin du numéro ; tout après paiement."""

    def setUp(self):
        super().setUp()
        decouverte = self.transaction.declaration_decouverte
        decouverte.photo_document.save('recto.png', ContentFile(damier()), save=False)
        decouverte.photo_document_verso.save('verso.png', ContentFile(damier(600, 400)), save=False)
        decouverte.save()
        self.decouverte = decouverte

    def detail(self, client):
        return client.get(self.url).json()['declaration_decouverte_detail']

    def test_numero_et_nom_masques(self):
        detail = self.detail(self.client_perdant)
        self.assertEqual(detail['numero_document'], '••••••877')
        self.assertEqual(detail['nom_sur_document'], 'KO••••I A•• M•••E')

    def test_photos_floutees_jamais_l_original(self):
        detail = self.detail(self.client_perdant)
        for champ, original in (('photo_document', self.decouverte.photo_document),
                                ('photo_document_verso', self.decouverte.photo_document_verso)):
            url = detail[champ]
            # Lien signé vers l'aperçu (jamais /media/), qui ne laisse pas deviner l'original
            self.assertNotIn('/media/', url)
            self.assertNotIn(original.name.split('/')[-1].split('.')[0], url)
            nom = nom_apercu(original.name)
            self.assertEqual(fichier_du_lien(url), nom)
            with default_storage.open(nom) as fichier:
                image = Image.open(fichier)
                image.load()
            self.assertEqual(image.format, 'JPEG')
            self.assertLessEqual(image.width, 480)
            # Le damier de 2 px (noir / blanc) devient un gris presque uni : plus rien de fin ne se lit
            self.assertLess(ImageStat.Stat(image.convert('L')).stddev[0], 10)

    def test_apercu_mis_en_cache(self):
        self.detail(self.client_perdant)
        nom = nom_apercu(self.decouverte.photo_document.name)
        date = default_storage.get_modified_time(nom)
        self.detail(self.client_perdant)
        self.assertEqual(default_storage.get_modified_time(nom), date)
        self.assertEqual(len(default_storage.listdir('apercus')[1]), 2)

    def test_photo_illisible_rien_plutot_que_l_original(self):
        DeclarationDecouverte.objects.filter(pk=self.decouverte.pk).update(photo_document='documents_trouves/absent.jpg')
        self.assertIsNone(self.detail(self.client_perdant)['photo_document'])

    def test_tout_devoile_apres_paiement(self):
        self.payer()
        detail = self.detail(self.client_perdant)
        self.assertEqual(detail['numero_document'], 'CI-998877')
        self.assertEqual(detail['nom_sur_document'], 'KOUASSI AYA MARIE')
        self.assertEqual(fichier_du_lien(detail['photo_document']), self.decouverte.photo_document.name)

    def test_rembourse_reste_masque(self):
        Transaction.objects.update(statut='rembourse')
        self.assertEqual(self.detail(self.client_perdant)['numero_document'], '••••••877')
        self.assertEqual(self.detail(self.client_perdant)['nom_sur_document'], 'KO••••I A•• M•••E')

    def test_inventeur_et_admin_voient_l_original(self):
        for client in (self.client_inventeur, self.client_pour(creer_compte(is_staff=True))):
            detail = self.detail(client)
            self.assertEqual(detail['numero_document'], 'CI-998877')
            self.assertEqual(detail['nom_sur_document'], 'KOUASSI AYA MARIE')
            self.assertEqual(fichier_du_lien(detail['photo_document']), self.decouverte.photo_document.name)

    def test_apercu_purge_avec_la_photo(self):
        self.detail(self.client_perdant)
        nom = nom_apercu(self.decouverte.photo_document.name)
        Transaction.objects.update(statut='rembourse')
        # Comme services.rembourser : la pièce trouvée est close
        DeclarationDecouverte.objects.update(statut='cloture')
        purger(timezone.now() + timedelta(days=1))
        self.assertFalse(default_storage.exists(nom))


class NumeroMasqueTestCase(BaseTestCase):

    def test_masquage(self):
        from transaction.serializers.transaction_serializer import masquer_numero
        self.assertEqual(masquer_numero('C0012345678'), '••••••••678')
        self.assertEqual(masquer_numero(''), '')
        self.assertEqual(masquer_numero(None), '')
        self.assertEqual(masquer_numero('AB'), '••')

    def test_masquage_du_nom(self):
        from transaction.serializers.transaction_serializer import masquer_nom
        self.assertEqual(masquer_nom('KOUASSI AMANI JEAN'), 'KO••••I A•••I J••N')
        self.assertEqual(masquer_nom("N'GUESSAN Kouakou-Yao"), "N'GU••••N Ko••••u-Y••")
        self.assertEqual(masquer_nom('DJABIA AKA EMMANUEL'), 'DJ•••A A•• EM•••••L')
        self.assertEqual(masquer_nom(''), '')
        self.assertEqual(masquer_nom(None), '')


class RegistreDepotTestCase(DossierTestCase):
    """Le registre du poste montre ce qu'a déclaré la personne qui a trouvé la pièce."""

    def test_champs_de_la_decouverte(self):
        self.payer()
        agent = self.client_guichet(creer_agent())
        reponse = agent.post('/api/v1/commissariat/depots/', {
            'code_dossier': self.transaction.code_depot, 'etat': 'bon', 'numero_piece_deposant': 'CI-1',
            'identite_verifiee': True, 'piece_conforme': True,
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        ligne = agent.get('/api/v1/commissariat/depots/').json()['results'][0]
        self.assertEqual(ligne['nom_sur_document'], 'KOUASSI AYA MARIE')
        self.assertEqual(ligne['lieu_decouverte'], 'Cocody')
        self.assertEqual(ligne['date_decouverte'], '2026-09-02')
        # Les champs existants restent
        self.assertEqual(ligne['nom_proprietaire'], 'KOUASSI AYA MARIE')

    def test_sans_decouverte(self):
        from commissariat.serializers.commissariat_serializers import DepotSerializer
        self.payer()
        reponse = self.client_guichet(creer_agent()).post('/api/v1/commissariat/depots/', {
            'code_dossier': self.transaction.code_depot, 'etat': 'bon', 'numero_piece_deposant': 'CI-1',
            'identite_verifiee': True, 'piece_conforme': True,
        }, format='json')
        self.assertEqual(reponse.status_code, 201)
        depot = Depot.objects.get()
        depot.dossier.declaration_decouverte = None
        donnees = DepotSerializer(depot).data
        self.assertEqual((donnees['nom_sur_document'], donnees['lieu_decouverte'], donnees['date_decouverte']),
                         ('', '', None))


class ValidationDeclarationsTestCase(BaseTestCase):
    """Noms complets en lettres, lieux avec au moins une lettre."""

    def setUp(self):
        self.client = self.client_pour(creer_compte())

    def perte(self, **champs):
        valeurs = {
            'type_document': 'cni', 'nom_proprietaire': 'Kouassi Aya Marie', 'numero_document': 'CI-1',
            'date_naissance': '1995-05-15', 'lieu_naissance': 'Abidjan',
            'date_perte': '2026-09-01', 'lieu_perte': 'Plateau',
        }
        valeurs.update(champs)
        return self.client.post(URL_PERTES, valeurs, format='json')

    def decouverte(self, **champs):
        valeurs = {
            'type_document': 'cni', 'nom_sur_document': 'Kouassi Aya Marie', 'numero_document': 'CI-1',
            'date_naissance': '1990-05-14', 'date_decouverte': '2026-09-02', 'lieu_decouverte': 'Cocody',
        }
        valeurs.update(champs)
        return self.client.post(URL_DECOUVERTES, valeurs, format='json')

    def assertRefuse(self, reponse, champ, message=None):
        self.assertEqual(reponse.status_code, 400, reponse.content)
        corps = reponse.json()
        self.assertIn(champ, corps['champs'])
        if message:
            self.assertEqual(corps['champs'][champ], [message])
            self.assertEqual(corps['erreur'], message)

    def test_noms_refuses(self):
        for nom in ('Kouassi', 'Kouassi 2', 'Kouassi Aya!', 'KOUASSI_AYA MARIE', '12 34'):
            with self.subTest(nom=nom):
                self.assertRefuse(self.perte(nom_proprietaire=nom), 'nom_proprietaire', MESSAGE_NOM)
                self.assertRefuse(self.decouverte(nom_sur_document=nom), 'nom_sur_document', MESSAGE_NOM)

    def test_noms_acceptes(self):
        for nom in ("N'Guessan Aya-Marie", 'Kouamé  Éloïse', 'Koné Fatoumata’s'):
            with self.subTest(nom=nom):
                self.assertEqual(self.perte(nom_proprietaire=nom).status_code, 201)
                reponse = self.decouverte(nom_sur_document=nom, numero_document=f'CI-{len(nom)}')
                self.assertEqual(reponse.status_code, 201, reponse.content)
        # Espaces superflus retirés
        self.assertEqual(self.perte(nom_proprietaire='  Kouamé   Éloïse ').json()['nom_proprietaire'], 'Kouamé Éloïse')

    def test_lieux(self):
        for lieu in ('A', '12', '--'):
            with self.subTest(lieu=lieu):
                self.assertRefuse(self.perte(lieu_perte=lieu), 'lieu_perte')
                self.assertRefuse(self.perte(lieu_naissance=lieu), 'lieu_naissance')
                self.assertRefuse(self.decouverte(lieu_decouverte=lieu), 'lieu_decouverte')
        self.assertEqual(self.perte(lieu_perte='Rue 12', lieu_naissance='').status_code, 201)
        self.assertEqual(self.decouverte(lieu_decouverte='arrêt 34').status_code, 201)

    def test_reclamation_sans_perte_prealable(self):
        decouverte = creer_decouverte(creer_compte())
        infos = {'decouverte': decouverte.pk, 'date_perte': '2026-09-01', 'lieu_perte': 'Plateau'}
        reponse = self.client.post(f'{URL}reclamer/', {**infos, 'nom_proprietaire': 'Kouassi 2'}, format='json')
        self.assertRefuse(reponse, 'nom_proprietaire', MESSAGE_NOM)
        reponse = self.client.post(f'{URL}reclamer/', {**infos, 'nom_proprietaire': 'Kouassi Aya', 'lieu_perte': '7'},
                                   format='json')
        self.assertRefuse(reponse, 'lieu_perte')
        # Nom valide mais différent de celui de la pièce (KOUASSI AYA MARIE) : refusé
        reponse = self.client.post(f'{URL}reclamer/', {**infos, 'nom_proprietaire': 'Kouassi Aya'}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('ne correspondent pas', reponse.json()['erreur'])
        reponse = self.client.post(f'{URL}reclamer/', {**infos, 'nom_proprietaire': 'Kouassi Aya Marie'}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)

    def test_recherche_meme_regle(self):
        reponse = self.client.post(f'{URL_PERTES}rechercher/', {'nom_proprietaire': 'Kouassi 2'}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(reponse.json()['erreur'], MESSAGE_NOM)


class MoteurMySQLTestCase(BaseTestCase):

    def test_moteur_mysql(self):
        import importlib
        import os
        from unittest import mock
        import klata.settings as reglages
        with mock.patch.dict(os.environ, {'DB_ENGINE': 'mysql'}):
            module = importlib.reload(reglages)
            self.assertEqual(module.DATABASES['default']['ENGINE'], 'django.db.backends.mysql')
        importlib.reload(reglages)


class CreneauxJoursFeriesTestCase(BaseTestCase):
    """Le calendrier de dépôt retire les jours fériés des 60 prochains jours."""

    def test_jours_feries(self):
        aujourd_hui = timezone.localdate()
        dans_10 = aujourd_hui + timedelta(days=10)
        for jour in (aujourd_hui - timedelta(days=1), dans_10, aujourd_hui + timedelta(days=61)):
            JourFerie.objects.update_or_create(date=jour, defaults={'libelle': 'Test'})
        reponse = self.client_pour(creer_compte()).get(f'{URL}creneaux/')
        self.assertEqual(reponse.status_code, 200)
        donnees = reponse.json()
        self.assertEqual(set(donnees), {'semaine', 'week_end', 'jours_feries'})
        self.assertIn(dans_10.isoformat(), donnees['jours_feries'])
        self.assertNotIn((aujourd_hui - timedelta(days=1)).isoformat(), donnees['jours_feries'])
        self.assertNotIn((aujourd_hui + timedelta(days=61)).isoformat(), donnees['jours_feries'])


class ListeDuStaffTestCase(DossierTestCase):
    """Un compte staff ne télécharge que ses propres dossiers dans son espace personnel."""

    def setUp(self):
        super().setUp()
        self.admin = creer_compte(is_staff=True)
        self.client_admin = self.client_pour(self.admin)

    def test_liste_limitee_a_ses_dossiers(self):
        self.assertEqual(self.client_admin.get(URL).json()['count'], 0)
        decouverte = creer_decouverte(creer_compte(), numero_document='CI-5')
        perte = creer_perte(self.admin, numero_document='CI-5')
        self.client_admin.post(f'{URL}reclamer/', {'decouverte': decouverte.pk, 'declaration_perte': perte.pk},
                               format='json')
        ids = [d['id'] for d in self.client_admin.get(URL).json()['results']]
        self.assertEqual(ids, [Transaction.objects.get(perdant=self.admin).pk])

    def test_tous_sur_demande(self):
        self.assertEqual(self.client_admin.get(f'{URL}?tous=1').json()['count'], 1)
        # Un compte ordinaire ne gagne rien avec ?tous=1
        self.assertEqual(self.client_pour(creer_compte()).get(f'{URL}?tous=1').json()['count'], 0)

    def test_acces_complet_hors_liste(self):
        self.assertEqual(self.client_admin.get(self.url).status_code, 200)
        self.payer()
        self.assertEqual(self.client_admin.post(f'{self.url}rembourser/').status_code, 200)
