"""
Fichiers envoyés jamais publics (audit avant production, constat E1) : l'API ne
renvoie que des liens signés de courte durée, /api/v1/fichiers/<jeton>/, et la
vue qui les sert refuse tout jeton invalide, expiré ou détourné.
"""
import json
import os
from unittest import mock

from django.core import signing
from django.core.exceptions import ImproperlyConfigured
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, override_settings
from rest_framework.test import APIClient

from base import fichiers
from commissariat.models import Depot
from document.apercu import nom_apercu
from document.models import DeclarationPerte
from tests.base_testcase import BaseTestCase
from tests.feature.test_correctifs_audit_octobre import MediaTemporaireMixin, damier
from tests.feature.test_correctifs_audit_production import ENV_PRODUCTION, image
from tests.support.factories import creer_compte
from tests.support.fichiers import fichier_du_lien, jeton_du_lien
from tests.support.scenarios import DossierTestCase, creer_agent

BASE_GUICHET = '/api/v1/commissariat/'
PROFIL = '/api/v1/compte/profil/'


def lien(nom):
    return fichiers.chemin_lien(nom)


class VueFichierPriveTestCase(MediaTemporaireMixin, BaseTestCase):

    def setUp(self):
        super().setUp()
        self.contenu = image(taille=(8, 6))
        self.nom = default_storage.save('pieces_identite/abc.png', ContentFile(self.contenu))
        self.autre = default_storage.save('pieces_identite/autre.png', ContentFile(image(taille=(5, 5))))

    def lire(self, url, **entetes):
        # Sans connexion : une balise <img> n'envoie pas d'en-tête Authorization
        return Client().get(url, **entetes)

    def assertIntrouvable(self, url):
        reponse = self.lire(url)
        self.assertEqual(reponse.status_code, 404)
        # Même réponse pour tous les refus : rien à deviner
        self.assertEqual(reponse.json(), {'erreur': 'Ressource introuvable.'})

    def test_lien_valide(self):
        reponse = self.lire(lien(self.nom))
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(b''.join(reponse.streaming_content), self.contenu)
        self.assertEqual(reponse['Content-Type'], 'image/png')
        self.assertEqual(reponse['Content-Disposition'], 'inline')
        self.assertEqual(reponse['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(reponse['Referrer-Policy'], 'no-referrer')
        controle = reponse['Cache-Control']
        self.assertTrue(controle.startswith('private, max-age='), controle)
        self.assertTrue(0 < int(controle.split('=')[1]) <= 600)
        self.assertNotIn('X-Accel-Redirect', reponse)

    def test_pas_de_406_pour_une_balise_img(self):
        self.assertEqual(self.lire(lien(self.nom), HTTP_ACCEPT='image/png').status_code, 200)
        self.assertEqual(self.lire(lien('pieces_identite/absent.png'), HTTP_ACCEPT='image/png').status_code, 404)

    def test_lien_expire(self):
        url = lien(self.nom)
        maintenant = fichiers._maintenant()
        with mock.patch('base.fichiers._maintenant', return_value=maintenant + 601):
            self.assertIntrouvable(url)

    @override_settings(FICHIERS_LIEN_DUREE_SECONDES=30)
    def test_duree_reglable(self):
        url = lien(self.nom)
        maintenant = fichiers._maintenant()
        self.assertEqual(self.lire(url).status_code, 200)
        with mock.patch('base.fichiers._maintenant', return_value=maintenant + 31):
            self.assertIntrouvable(url)

    def test_jeton_modifie(self):
        jeton = jeton_du_lien(lien(self.nom))
        donnees, signature = jeton.rsplit(':', 1)
        for faux in (
            f'{donnees}:{signature[:-1]}{"A" if signature[-1] != "A" else "B"}',
            f'{donnees[:-2]}xx:{signature}',
            signing.dumps({'f': self.nom, 'e': 9_999_999_999}, salt='autre-sel'),
            signing.dumps({'f': self.nom, 'e': 9_999_999_999}, salt=fichiers.SEL, key='autre-cle'),
            'nimportequoi',
        ):
            with self.subTest(faux=faux):
                self.assertIntrouvable(f'/api/v1/fichiers/{faux}/')

    def test_un_lien_ne_donne_pas_un_autre_fichier(self):
        jeton = jeton_du_lien(lien(self.nom))
        donnees, horodatage = jeton.split(':')[0], jeton.split(':', 1)[1]
        contenu = json.loads(signing.b64_decode(donnees.encode()))
        contenu['f'] = self.autre
        detourne = signing.b64_encode(json.dumps(contenu, separators=(',', ':')).encode()).decode()
        self.assertIntrouvable(f'/api/v1/fichiers/{detourne}:{horodatage}/')
        # Et pas de chemin ajouté derrière le jeton
        self.assertEqual(self.lire(lien(self.nom) + '../autre.png').status_code, 404)

    def test_traversee_refusee(self):
        # Même signé (par erreur), un chemin hors de MEDIA_ROOT n'est jamais servi
        parent = os.path.dirname(os.path.realpath(default_storage.location))
        with open(os.path.join(parent, 'hors_media.txt'), 'w') as fichier:
            fichier.write('secret')
        self.addCleanup(os.remove, os.path.join(parent, 'hors_media.txt'))
        for nom in ('../hors_media.txt', 'pieces_identite/../../hors_media.txt',
                    os.path.join(parent, 'hors_media.txt'), '/etc/passwd', '.', 'pieces_identite'):
            with self.subTest(nom=nom):
                self.assertIntrouvable(lien(nom))

    def test_fichier_absent(self):
        self.assertIntrouvable(lien('pieces_identite/absent.png'))

    @override_settings(FICHIERS_X_ACCEL_PREFIX='/fichiers-prives/')
    def test_x_accel_redirect(self):
        reponse = self.lire(lien(self.nom))
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse['X-Accel-Redirect'], f'/fichiers-prives/{self.nom}')
        self.assertEqual(reponse.content, b'')
        self.assertEqual(reponse['Content-Type'], 'image/png')
        self.assertTrue(reponse['Cache-Control'].startswith('private, max-age='))
        self.assertEqual(reponse['X-Content-Type-Options'], 'nosniff')
        # Refus inchangés : nginx n'est jamais sollicité
        self.assertIntrouvable(lien('../hors_media.txt'))

    def test_stockage_ne_donne_jamais_media(self):
        url = default_storage.url(self.nom)
        self.assertTrue(url.startswith('/api/v1/fichiers/'))
        self.assertEqual(fichier_du_lien(url), self.nom)

    def test_media_n_est_plus_servi(self):
        self.assertEqual(self.lire(f'/media/{self.nom}').status_code, 404)


def tous_les_liens(donnees):
    """Toutes les valeurs texte qui sont des liens de fichier, à n'importe quelle profondeur."""
    if isinstance(donnees, dict):
        for valeur in donnees.values():
            yield from tous_les_liens(valeur)
    elif isinstance(donnees, list):
        for valeur in donnees:
            yield from tous_les_liens(valeur)
    elif isinstance(donnees, str) and '/api/v1/fichiers/' in donnees:
        yield donnees


class AucuneAdresseMediaTestCase(MediaTemporaireMixin, DossierTestCase):
    """Transversal : aucune réponse de l'API ne contient /media/, et chaque lien rendu s'ouvre."""

    def setUp(self):
        super().setUp()
        decouverte = self.transaction.declaration_decouverte
        decouverte.photo_document.save('recto.png', ContentFile(damier(200, 120)), save=False)
        decouverte.photo_document_verso.save('verso.png', ContentFile(damier(200, 120)), save=False)
        decouverte.save()
        self.decouverte = decouverte
        for compte in (self.perdant, self.inventeur):
            compte.piece_identite_recto.save('recto.png', ContentFile(image()), save=False)
            compte.piece_identite_verso.save('verso.png', ContentFile(image()), save=False)
            compte.save()
        perte = DeclarationPerte.objects.get()
        perte.piece_identite_recto.save('recto.png', ContentFile(image()), save=False)
        perte.save()

    def verifier(self, client, url, attendus=1):
        reponse = client.get(url)
        self.assertEqual(reponse.status_code, 200, (url, reponse.content))
        self.assertNotIn(b'/media/', reponse.content, url)
        liens = list(tous_les_liens(reponse.json()))
        self.assertGreaterEqual(len(liens), attendus, url)
        for adresse in liens:
            self.assertTrue(adresse.startswith('http://testserver/api/v1/fichiers/'), adresse)
            self.assertEqual(APIClient().get(adresse).status_code, 200, adresse)
        return reponse.json()

    def test_profil(self):
        profil = self.verifier(self.client_perdant, PROFIL, attendus=2)
        self.assertEqual(fichier_du_lien(profil['piece_identite_recto']), self.perdant.piece_identite_recto.name)

    def test_declarations(self):
        self.verifier(self.client_perdant, '/api/v1/document/pertes/')
        self.verifier(self.client_inventeur, '/api/v1/document/decouvertes/', attendus=2)
        self.verifier(self.client_inventeur, f'/api/v1/document/decouvertes/{self.decouverte.pk}/', attendus=2)

    def test_dossier_avant_paiement(self):
        self.verifier(self.client_inventeur, self.url, attendus=2)
        self.verifier(self.client_inventeur, '/api/v1/transaction/transactions/', attendus=2)
        detail = self.verifier(self.client_perdant, self.url, attendus=2)['declaration_decouverte_detail']
        # Le propriétaire qui n'a pas payé ne reçoit que l'aperçu flouté
        self.assertEqual(fichier_du_lien(detail['photo_document']), nom_apercu(self.decouverte.photo_document.name))
        self.assertEqual(fichier_du_lien(detail['photo_document_verso']),
                         nom_apercu(self.decouverte.photo_document_verso.name))
        servi = b''.join(APIClient().get(detail['photo_document']).streaming_content)
        with self.decouverte.photo_document.open('rb') as original:
            self.assertNotEqual(servi, original.read())
        self.assertTrue(servi.startswith(b'\xff\xd8'))  # JPEG de l'aperçu, pas le PNG d'origine

    def test_dossier_apres_paiement(self):
        self.payer()
        detail = self.verifier(self.client_perdant, self.url, attendus=2)['declaration_decouverte_detail']
        self.assertEqual(fichier_du_lien(detail['photo_document']), self.decouverte.photo_document.name)
        self.verifier(self.client_perdant, '/api/v1/transaction/transactions/', attendus=2)

    def test_guichet_agent(self):
        self.payer()
        client_agent = self.client_guichet(creer_agent())
        depot = client_agent.post(f'{BASE_GUICHET}depots/', {
            'code_dossier': self.transaction.code_depot, 'etat': 'bon', 'numero_piece_deposant': 'CI-1',
            'identite_verifiee': 'true', 'piece_conforme': 'true',
            'photo': SimpleUploadedFile('piece.png', image(), content_type='image/png'),
        }, format='multipart')
        self.assertEqual(depot.status_code, 201, depot.content)
        self.assertNotIn(b'/media/', depot.content)
        self.assertEqual(fichier_du_lien(depot.json()['photo_depot']), Depot.objects.get().photo_depot.name)
        self.verifier(client_agent, f'{BASE_GUICHET}depots/')
        self.verifier(client_agent, f'{BASE_GUICHET}depots/{Depot.objects.get().pk}/')
        self.verifier(client_agent, f'{BASE_GUICHET}dossiers/{self.transaction.code_depot}/')
        self.verifier(client_agent, f'{BASE_GUICHET}dossiers/{self.transaction.code_retrait}/')
        reclamation = client_agent.post(f'{BASE_GUICHET}reclamations/', {'code_retrait': self.transaction.code_retrait},
                                        format='json')
        self.assertEqual(reclamation.status_code, 201, reclamation.content)
        self.assertNotIn(b'/media/', reclamation.content)
        self.assertEqual(len(list(tous_les_liens(reclamation.json()))), 1)

    def test_supervision_et_vue_admin_du_dossier(self):
        client_staff = self.client_pour(creer_compte(is_staff=True))
        self.verifier(client_staff, '/api/v1/supervision/', attendus=0)
        self.verifier(client_staff, self.url, attendus=2)


class AdministrationTestCase(MediaTemporaireMixin, DossierTestCase):
    """L'équipe valide les identités dans l'administration : photos par lien signé, jamais /media/."""

    def setUp(self):
        super().setUp()
        self.perdant.piece_identite_recto.save('recto.png', ContentFile(image()), save=False)
        self.perdant.save()
        decouverte = self.transaction.declaration_decouverte
        decouverte.photo_document.save('recto.png', ContentFile(image()), save=True)
        self.staff = Client()
        self.staff.force_login(creer_compte(is_staff=True, is_superuser=True))

    def test_fiches_sans_media(self):
        from django.conf import settings
        admin = '/' + settings.ADMIN_URL
        for url, nom in (
            (f'{admin}compte/compte/{self.perdant.pk}/change/', self.perdant.piece_identite_recto.name),
            (f'{admin}document/declarationdecouverte/{self.transaction.declaration_decouverte_id}/change/',
             self.transaction.declaration_decouverte.photo_document.name),
            (f'{admin}document/declarationperte/{self.transaction.declaration_perte_id}/change/', None),
        ):
            with self.subTest(url=url):
                reponse = self.staff.get(url)
                self.assertEqual(reponse.status_code, 200)
                page = reponse.content.decode()
                self.assertNotIn('/media/', page)
                if nom:
                    self.assertIn('<img src="/api/v1/fichiers/', page)
                    jeton = page.split('<img src="/api/v1/fichiers/', 1)[1].split('/', 1)[0]
                    self.assertEqual(fichiers.lire(jeton)[0], nom)


class ConfigurationProductionFichiersTestCase(BaseTestCase):

    def test_media_root_obligatoire_et_absolu(self):
        from klata.settings import verifier_config_production
        for valeur in (None, '', 'media', 'fichiers/prives'):
            environ = {k: v for k, v in ENV_PRODUCTION.items() if k != 'MEDIA_ROOT'}
            if valeur is not None:
                environ['MEDIA_ROOT'] = valeur
            with self.subTest(valeur=valeur), self.assertRaisesMessage(ImproperlyConfigured, 'MEDIA_ROOT'):
                verifier_config_production(environ)

    def test_prefixe_x_accel(self):
        from klata.settings import verifier_config_production
        verifier_config_production({**ENV_PRODUCTION, 'FICHIERS_X_ACCEL_PREFIX': '/fichiers-prives/'})
        with self.assertRaisesMessage(ImproperlyConfigured, 'FICHIERS_X_ACCEL_PREFIX'):
            verifier_config_production({**ENV_PRODUCTION, 'FICHIERS_X_ACCEL_PREFIX': 'fichiers-prives'})
