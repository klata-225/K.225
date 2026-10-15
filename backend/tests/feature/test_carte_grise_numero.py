from document.models import DeclarationDecouverte, DeclarationPerte, TypeDocument
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte

URL_PERTES = '/api/v1/document/pertes/'
URL_DECOUVERTES = '/api/v1/document/decouvertes/'
URL_RECLAMER = '/api/v1/transaction/transactions/reclamer/'
MESSAGE = "Indiquez le numéro d'immatriculation inscrit sur la carte grise."


class CarteGriseNumeroTestCase(BaseTestCase):
    """Carte grise : l'immatriculation est le seul moyen fiable de rapprocher les pièces."""

    def setUp(self):
        self.compte = creer_compte()
        self.client = self.client_pour(self.compte)

    def perte(self, **champs):
        return {
            'type_document': 'carte-grise', 'nom_proprietaire': 'Kouassi Aya Marie',
            'date_perte': '2026-09-01', 'lieu_perte': 'Plateau', **champs,
        }

    def decouverte(self, **champs):
        return {
            'type_document': 'CARTE_GRISE', 'nom_sur_document': 'Kouassi Aya Marie',
            'date_decouverte': '2026-09-02', 'lieu_decouverte': 'Cocody', **champs,
        }

    def test_perte_sans_numero_refusee(self):
        for numero in (None, '', '   '):
            with self.subTest(numero=numero):
                donnees = self.perte() if numero is None else self.perte(numero_document=numero)
                reponse = self.client.post(URL_PERTES, donnees, format='json')
                self.assertEqual(reponse.status_code, 400, reponse.content)
                self.assertEqual(reponse.json()['champs']['numero_document'], [MESSAGE])
                self.assertEqual(reponse.json()['erreur'], MESSAGE)
        self.assertFalse(DeclarationPerte.objects.exists())

    def test_decouverte_sans_numero_refusee(self):
        reponse = self.client.post(URL_DECOUVERTES, self.decouverte(), format='json')
        self.assertEqual(reponse.status_code, 400, reponse.content)
        self.assertEqual(reponse.json()['champs']['numero_document'], [MESSAGE])
        self.assertEqual(reponse.json()['erreur'], MESSAGE)
        self.assertFalse(DeclarationDecouverte.objects.exists())

    def test_avec_numero_acceptee(self):
        self.assertEqual(self.client.post(URL_PERTES, self.perte(numero_document='1234 AB 01'),
                                          format='json').status_code, 201)
        self.assertEqual(self.client.post(URL_DECOUVERTES, self.decouverte(numero_document='1234 AB 01'),
                                          format='json').status_code, 201)

    def test_autres_types_sans_numero_acceptes(self):
        reponse = self.client.post(URL_PERTES, self.perte(type_document='cni'), format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)

    def test_modification_qui_efface_le_numero_refusee(self):
        perte = creer_perte(self.compte, type_document=TypeDocument.objects.get(nom='CARTE_GRISE'),
                            numero_document='1234 AB 01')
        reponse = self.client.patch(f'{URL_PERTES}{perte.pk}/', {'numero_document': ''}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.content)
        # Modification d'un autre champ : le numéro enregistré suffit
        reponse = self.client.patch(f'{URL_PERTES}{perte.pk}/', {'lieu_perte': 'Cocody'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)

    def test_reclamation_sans_declaration_exige_le_numero(self):
        decouverte = creer_decouverte(creer_compte(), type_document=TypeDocument.objects.get(nom='CARTE_GRISE'),
                                      numero_document='1234 AB 01')
        infos = {'decouverte': decouverte.pk, 'nom_proprietaire': 'Kouassi Aya Marie',
                 'date_perte': '2026-09-01', 'lieu_perte': 'Plateau'}
        reponse = self.client.post(URL_RECLAMER, infos, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.content)
        self.assertEqual(reponse.json()['champs']['numero_document'], [MESSAGE])
        self.assertEqual(reponse.json()['erreur'], MESSAGE)
        reponse = self.client.post(URL_RECLAMER, {**infos, 'numero_document': '1234 AB 01'}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
