from decimal import Decimal

from rest_framework.test import APIClient

from base.utils import empreinte_numero
from document.models import DeclarationPerte, TypeDocument
from notification.models.notification import Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from transaction.models.transaction import Transaction

URL_PERTES = '/api/v1/document/pertes/'
URL_DECOUVERTES = '/api/v1/document/decouvertes/'


class GrilleTypesTestCase(BaseTestCase):
    """Grille validée : prix = inventeur + police + KLATA net ; part brute KLATA = police + net."""

    GRILLE = {
        # slug : (libellé, prix, inventeur, police, KLATA net)
        'cni': ("Carte Nationale d'Identité", 5000, 4000, 550, 450),
        'attestation': ("Attestation d'identité", 5000, 4000, 550, 450),
        'license': ('Permis de conduire', 7000, 5500, 800, 700),
        'carte-grise': ('Carte grise', 7000, 5500, 800, 700),
        'passport': ('Passeport', 10000, 8000, 1000, 1000),
        'bank-card': ('Carte bancaire', 10000, 8000, 1000, 1000),
    }

    def test_grille_exposee(self):
        types = {t['slug']: t for t in APIClient().get('/api/v1/document/types/').json()}
        self.assertEqual(set(types), set(self.GRILLE))
        for slug, (libelle, prix, inventeur, police, net) in self.GRILLE.items():
            with self.subTest(slug=slug):
                t = types[slug]
                self.assertEqual(t['libelle'], libelle)
                self.assertEqual(
                    [Decimal(t[c]) for c in ('montant_recompense', 'montant_inventeur', 'part_police',
                                             'commission_klata', 'part_klata_brute')],
                    [prix, inventeur, police, net, police + net],
                )

    def test_codes_des_nouveaux_types(self):
        self.assertEqual(TypeDocument.objects.get(slug='attestation').nom, 'ATTESTATION')
        self.assertEqual(TypeDocument.objects.get(slug='carte-grise').nom, 'CARTE_GRISE')


class DeclarationsNouveauxTypesTestCase(BaseTestCase):

    def setUp(self):
        self.perdant = creer_compte()
        self.client = self.client_pour(self.perdant)

    def test_perte_d_attestation_comme_une_cni(self):
        reponse = self.client.post(URL_PERTES, {
            'type_document': 'attestation',
            'nom_proprietaire': 'Kouassi Aya Marie',
            'numero_document': 'AT-445566',
            'date_naissance': '1995-05-15',
            'lieu_naissance': 'Abidjan',
            'date_perte': '2026-09-01',
            'lieu_perte': 'Plateau',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        perte = DeclarationPerte.objects.get()
        self.assertEqual(perte.type_document.nom, 'ATTESTATION')
        self.assertEqual(str(perte.date_naissance), '1995-05-15')

    def test_perte_de_carte_grise_par_immatriculation(self):
        reponse = self.client.post(URL_PERTES, {
            'type_document': 'carte-grise',
            'nom_proprietaire': 'Koffi Yao Serge',
            'numero_document': '1234 AB 01',
            'date_perte': '2026-09-01',
            'lieu_perte': 'Yopougon',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        perte = DeclarationPerte.objects.get()
        # Le numéro d'immatriculation est comparé sans espaces ni tirets
        self.assertEqual((perte.type_document.nom, perte.numero_normalise),
                         ('CARTE_GRISE', empreinte_numero('1234-AB-01')))

    def test_decouverte_par_code(self):
        reponse = self.client_pour(creer_compte()).post(URL_DECOUVERTES, {
            'type_document': 'CARTE_GRISE',
            'nom_sur_document': 'Koffi Yao Serge',
            'numero_document': '1234-AB-01',
            'date_decouverte': '2026-09-02',
            'lieu_decouverte': 'Cocody',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)


class AppariementNouveauxTypesTestCase(BaseTestCase):

    def setUp(self):
        self.perdant = creer_compte()
        self.inventeur = creer_compte()
        self.attestation = TypeDocument.objects.get(nom='ATTESTATION')
        self.carte_grise = TypeDocument.objects.get(nom='CARTE_GRISE')

    def alertes(self):
        return Notification.objects.filter(destinataire=self.perdant, type_notif='MATCH').count()

    def test_attestation_retrouvee(self):
        with self.executer_on_commit():
            creer_perte(self.perdant, type_document=self.attestation, numero_document='AT-1')
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, type_document=self.attestation, numero_document='at 1')
        self.assertEqual(self.alertes(), 1)

    def test_carte_grise_retrouvee_par_immatriculation(self):
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, type_document=self.carte_grise, numero_document='1234-AB-01',
                             nom_sur_document='KOFFI YAO SERGE')
        with self.executer_on_commit():
            creer_perte(self.perdant, type_document=self.carte_grise, numero_document='1234 AB 01',
                        nom_proprietaire='Serge Koffi Yao')
        self.assertEqual(self.alertes(), 1)

    def test_pas_de_correspondance_entre_types(self):
        # Même numéro et même nom, mais une CNI n'est pas une attestation
        with self.executer_on_commit():
            creer_decouverte(self.inventeur, type_document=self.attestation)
        with self.executer_on_commit():
            creer_perte(self.perdant)
        self.assertEqual(self.alertes(), 0)

    def test_dossier_au_tarif_de_la_carte_grise(self):
        decouverte = creer_decouverte(self.inventeur, type_document=self.carte_grise, numero_document='1234AB01')
        perte = creer_perte(self.perdant, type_document=self.carte_grise, numero_document='1234AB01')
        reponse = self.client_pour(self.perdant).post('/api/v1/transaction/transactions/reclamer/', {
            'decouverte': decouverte.pk, 'declaration_perte': perte.pk,
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        dossier = Transaction.objects.get()
        self.assertEqual(
            (dossier.montant_recompense, dossier.montant_inventeur, dossier.part_police, dossier.commission_klata),
            (7000, 5500, 800, 700),
        )

    def test_dossier_au_tarif_de_l_attestation(self):
        decouverte = creer_decouverte(self.inventeur, type_document=self.attestation)
        perte = creer_perte(self.perdant, type_document=self.attestation)
        self.client_pour(self.perdant).post('/api/v1/transaction/transactions/reclamer/', {
            'decouverte': decouverte.pk, 'declaration_perte': perte.pk,
        }, format='json')
        dossier = Transaction.objects.get()
        self.assertEqual(
            (dossier.montant_recompense, dossier.montant_inventeur, dossier.part_police, dossier.commission_klata),
            (5000, 4000, 550, 450),
        )
