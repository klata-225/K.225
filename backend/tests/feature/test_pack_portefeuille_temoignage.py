from decimal import Decimal

from django.test import override_settings
from rest_framework.test import APIClient

from tests.base_testcase import BaseTestCase
from document.models import TypeDocument
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import JETON_WEBHOOK, URL_WEBHOOK, DossierTestCase
from transaction import pack
from transaction.models import Lot, ReferencePaiement, Retrait
from transaction.models.transaction import Transaction

URL = '/api/v1/transaction/transactions/'


class RepartitionTestCase(BaseTestCase):
    """Pack au plafond de 15 000 : 12 000 à l'inventeur, 1 500 à la police, 1 500 à KLATA, au franc près."""

    def test_repartition_exacte(self):
        for poids in ([2500, 2500, 5500], [8000, 8000], [2500, 5500, 5500, 8000], [1] * 7):
            with self.subTest(poids=poids):
                parts = pack.repartir(15000, 1500, poids, 1500)
                self.assertEqual(len(parts), len(poids))
                self.assertEqual(sum(r for r, _, _, _ in parts), 15000)
                self.assertEqual(sum(c for _, c, _, _ in parts), 1500)
                self.assertEqual(sum(p for _, _, p, _ in parts), 1500)
                self.assertEqual(sum(i for _, _, _, i in parts), 12000)
                for recompense, commission, police, inventeur in parts:
                    self.assertEqual(commission + police + inventeur, recompense)
                    self.assertTrue(min(commission, police, inventeur) >= 0)
                    self.assertGreater(police, 0)
                    self.assertEqual(recompense, recompense.to_integral_value())

    def test_repartition_au_prorata_des_prix_en_pack(self):
        # 2 CNI et un permis (10 500) : chaque pièce garde son prix en pack, 10 % police et 10 % KLATA
        parts = pack.repartir(10500, 1050, [2500, 2500, 5500], 1050)
        self.assertEqual([r for r, _, _, _ in parts], [2500, 2500, 5500])
        self.assertEqual([p for _, _, p, _ in parts], [250, 250, 550])
        self.assertEqual([c for _, c, _, _ in parts], [250, 250, 550])

    def test_parts_extremes(self):
        # Tout à KLATA et à la police, rien à l'inventeur : aucune part négative
        for nombre in (2, 3, 4, 5):
            parts = pack.repartir(10, 5, [1] * nombre, 5)
            self.assertEqual(sum(c for _, c, _, _ in parts), 5)
            self.assertEqual(sum(p for _, _, p, _ in parts), 5)
            self.assertTrue(all(i == 0 and c >= 0 and p >= 0 for _, c, p, i in parts))

    def test_parts_superieures_au_prix_refusees(self):
        with self.assertRaises(pack.ErreurPack):
            pack.repartir(15000, 10000, [1, 1, 1], 6000)

    def test_parts_du_pack(self):
        self.assertEqual(pack.parts_pack(10500), {
            'montant_recompense': 10500, 'montant_inventeur': 8400, 'part_police': 1050,
            'commission_klata': 1050, 'part_klata_brute': 2100,
        })

    @override_settings(PACK_TAUX_KLATA=95)
    def test_configuration_incoherente(self):
        from django.core.exceptions import ImproperlyConfigured
        with self.assertRaises(ImproperlyConfigured):
            pack.tarif_pack()

    def test_part_klata_brute_en_chaine_decimale(self):
        from transaction.serializers.pack_portefeuille_serializers import LotSerializer
        lot = Lot(montant_recompense=15000, commission_klata=Decimal('1500.00'), part_police=Decimal('1500.00'),
                  montant_inventeur=12000)
        self.assertEqual(LotSerializer(lot).data['part_klata_brute'], '3000.00')

    def test_tarif_public(self):
        reponse = APIClient().get('/api/v1/transaction/packs/tarif/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json(), {
            'nombre_minimum': 2, 'montant_recompense': 15000, 'montant_inventeur': 12000,
            'part_police': 1500, 'commission_klata': 1500, 'part_klata_brute': 3000,
        })

    def test_prix_en_pack_publies(self):
        types = {t['nom']: t['prix_pack'] for t in APIClient().get('/api/v1/document/types/').json()}
        self.assertEqual(types['CNI'], '2500.00')
        self.assertEqual(types['PERMIS'], '5500.00')
        self.assertEqual(types['CARTE_BANCAIRE'], '8000.00')


@override_settings(GENIUS_PAY_WEBHOOK_TOKEN=JETON_WEBHOOK)
class PackTestCase(BaseTestCase):
    """
<<<<<<< Updated upstream
    3 pièces du même propriétaire trouvées par la même personne (une CNI à 3 000, un
    permis à 7 000 et un passeport à 10 000, soit 20 000 à l'unité) : un seul paiement de 15 000 FCFA.
=======
    3 pièces du même propriétaire trouvées par la même personne (2 CNI à 3 000 et un
    permis à 7 000, soit 13 000 à l'unité) : un seul paiement de 10 500 FCFA
    (2 500 + 2 500 + 5 500 en pack), dont 8 400 à l'inventeur, 1 050 à la police, 1 050 à KLATA.
>>>>>>> Stashed changes
    """

    def setUp(self):
        self.proprietaire = creer_compte()
        self.inventeur = creer_compte()
        self.client_proprietaire = self.client_pour(self.proprietaire)
        self.client_inventeur = self.client_pour(self.inventeur)
        self.dossiers = [self.dossier_accorde('CI-0', self.inventeur), self.dossier_accorde('PC-1', self.inventeur, 'PERMIS'),
                         self.dossier_accorde('PA-2', self.inventeur, 'PASSEPORT')]
        # Tarifs unitaires (récompense, part de la police, commission KLATA) par dossier
        self.unitaires = {i: (r, p, c) for i, r, p, c in Transaction.objects.filter(pk__in=self.dossiers)
                          .values_list('pk', 'montant_recompense', 'part_police', 'commission_klata')}

    def dossier_accorde(self, numero, inventeur, type_nom='CNI'):
        type_doc = TypeDocument.objects.get(nom=type_nom)
        decouverte = creer_decouverte(inventeur, type_document=type_doc, numero_document=numero)
        perte = creer_perte(self.proprietaire, type_document=type_doc, numero_document=numero)
        dossier = self.client_proprietaire.post(f'{URL}reclamer/', {
            'decouverte': decouverte.pk, 'declaration_perte': perte.pk,
        }, format='json').json()
        self.client_pour(inventeur).post(f"{URL}{dossier['id']}/accorder_acces/")
        return dossier['id']

    def creer(self, ids=None):
        return self.client_proprietaire.post('/api/v1/transaction/packs/', {'dossiers': ids or self.dossiers},
                                             format='json')

    def test_pack_et_paiement_unique(self):
        reponse = self.creer()
        self.assertEqual(reponse.status_code, 201, reponse.content)
        lot = reponse.json()
        self.assertEqual(Decimal(lot['montant_recompense']), 10500)
        self.assertEqual(Decimal(lot['montant_inventeur']), 8400)
        self.assertEqual(Decimal(lot['part_police']), 1050)
        self.assertEqual(Decimal(lot['commission_klata']), 1050)
        self.assertEqual(Decimal(lot['part_klata_brute']), 2100)

        # Une pièce du pack ne se paie pas seule
        self.assertEqual(self.client_proprietaire.post(f'{URL}{self.dossiers[0]}/initier_sequestre/').status_code, 400)

        self.assertEqual(self.client_proprietaire.post(f"/api/v1/transaction/packs/{lot['id']}/payer/").status_code, 200)
        reference = ReferencePaiement.objects.get(lot_id=lot['id']).reference
        reponse = APIClient().post(URL_WEBHOOK, {'reference': reference, 'statut': 'SUCCESS', 'montant': '10500.00'},
                                   format='json', HTTP_X_GENIUS_WEBHOOK_TOKEN=JETON_WEBHOOK)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        dossiers = Transaction.objects.filter(pk__in=self.dossiers).order_by('pk')
        self.assertTrue(all(d.statut == 'en_sequestre' and d.code_depot for d in dossiers))
        self.assertEqual(sum(d.montant_inventeur for d in dossiers), 8400)
        self.assertEqual(sum(d.commission_klata for d in dossiers), 1050)
        # Chaque pièce porte sa part de la police, au prorata de son prix en pack :
        # elle ira au poste qui la rendra
        self.assertEqual([d.part_police for d in dossiers], [250, 250, 550])
        self.assertEqual([d.montant_recompense for d in dossiers], [2500, 2500, 5500])

    def test_propositions(self):
        url = '/api/v1/transaction/packs/propositions/'
        autre = self.dossier_accorde('CI-X', creer_compte())
        propositions = self.client_proprietaire.get(url).json()
        self.assertEqual(len(propositions), 1)
        self.assertEqual(sorted(propositions[0]['dossiers']), sorted(self.dossiers))
        self.assertNotIn(autre, propositions[0]['dossiers'])
<<<<<<< Updated upstream
        self.assertEqual(propositions[0]['montant_pack'], 15000)
        self.assertEqual(propositions[0]['montant_unitaire_total'], 20000)
        self.assertEqual((propositions[0]['pourboires'], propositions[0]['economie']), (0, 5000))
        self.assertEqual(propositions[0]['tarif']['montant_inventeur'], 10000)
=======
        self.assertEqual(propositions[0]['montant_pack'], 10500)
        self.assertEqual(propositions[0]['montant_unitaire_total'], 13000)
        self.assertEqual((propositions[0]['pourboires'], propositions[0]['economie']), (0, 2500))
        self.assertEqual(propositions[0]['tarif']['montant_inventeur'], 8400)
>>>>>>> Stashed changes
        # Une fois le pack créé, il n'est plus proposé
        self.creer()
        self.assertEqual(self.client_proprietaire.get(url).json(), [])

    def test_minimum_deux_pieces(self):
        self.assertEqual(self.creer(self.dossiers[:1]).status_code, 400)
        self.assertEqual(self.creer(self.dossiers[:2]).status_code, 201)

    def test_meme_personne_obligatoire(self):
        autre = self.dossier_accorde('CI-X', creer_compte())
        self.assertEqual(self.creer(self.dossiers[:2] + [autre]).status_code, 400)

    def test_dossiers_d_un_autre_refuses(self):
        self.assertEqual(self.client_pour(creer_compte()).post(
            '/api/v1/transaction/packs/', {'dossiers': self.dossiers}, format='json').status_code, 400)

    def test_dissolution_retablit_les_tarifs(self):
        lot_id = self.creer().json()['id']
        self.assertEqual(self.client_proprietaire.post(f'/api/v1/transaction/packs/{lot_id}/dissoudre/').status_code, 204)
        for dossier in Transaction.objects.filter(pk__in=self.dossiers):
            self.assertEqual(dossier.montant_recompense, self.unitaires[dossier.pk][0])
            self.assertIsNone(dossier.lot_id)

    def verifier_pack_de(self, nombre, prix_attendu):
        ids = self.dossiers + [self.dossier_accorde(f'CI-{nombre}-{i}', self.inventeur) for i in range(nombre - 3)]
        lot = self.creer(ids).json()
        dossiers = Transaction.objects.filter(pk__in=ids)
        self.assertEqual(len(lot['dossiers']), nombre)
        self.assertEqual(sum(d.montant_recompense for d in dossiers), prix_attendu)
        self.assertEqual(sum(d.part_police for d in dossiers), prix_attendu // 10)
        self.assertEqual(sum(d.commission_klata for d in dossiers), prix_attendu // 10)
        self.assertEqual(sum(d.montant_inventeur for d in dossiers), prix_attendu - 2 * (prix_attendu // 10))
        self.assertTrue(all(d.part_police > 0 for d in dossiers))
        pack.dissoudre_lot(Lot.objects.get(pk=lot['id']))
        for dossier in Transaction.objects.filter(pk__in=ids):
            self.assertEqual((dossier.montant_recompense, dossier.part_police, dossier.commission_klata),
                             self.unitaires.get(dossier.pk, (3000, 300, 200)))

    def test_pack_de_quatre_pieces(self):
        # 3 CNI et un permis : 2 500 × 3 + 5 500 = 13 000
        self.verifier_pack_de(4, 13000)

    def test_pack_de_cinq_pieces_plafonne(self):
        # 4 CNI et un permis : 15 500 en pack, ramené au plafond de 15 000
        self.verifier_pack_de(5, 15000)

    def test_pack_ancien_garde_ses_montants(self):
        # Pack créé avant la grille actuelle (12 000 / 1 500 / 1 500), tarifs unitaires à trois valeurs
        lot = Lot.objects.create(
            perdant=self.proprietaire, inventeur=self.inventeur, montant_recompense=15000, commission_klata=1500,
            part_police=1500, montant_inventeur=12000,
            montants_unitaires={str(i): ['5000', '500', '4500'] for i in self.dossiers},
        )
        Transaction.objects.filter(pk__in=self.dossiers).update(lot=lot)
        vu = self.client_proprietaire.get(f'/api/v1/transaction/packs/{lot.pk}/').json()
        self.assertEqual((Decimal(vu['montant_inventeur']), Decimal(vu['commission_klata'])), (12000, 1500))
        pack.dissoudre_lot(lot)
        for dossier in Transaction.objects.filter(pk__in=self.dossiers):
            self.assertEqual((dossier.montant_recompense, dossier.commission_klata, dossier.part_police),
                             (5000, 500, 0))

    def test_desistement_defait_le_pack(self):
        lot_id = self.creer().json()['id']
        self.client_proprietaire.post(f'{URL}{self.dossiers[0]}/annuler/')
        self.assertEqual(Lot.objects.get(pk=lot_id).statut, 'dissous')
<<<<<<< Updated upstream
        self.assertEqual(Transaction.objects.get(pk=self.dossiers[1]).montant_recompense, 7000)  # le permis
=======
        self.assertEqual(Transaction.objects.get(pk=self.dossiers[1]).montant_recompense, 3000)
>>>>>>> Stashed changes

    # --- Doublons, plafond, plusieurs inventeurs -----------------------------------

    def autre_proprietaire(self):
        self.proprietaire = creer_compte()
        self.client_proprietaire = self.client_pour(self.proprietaire)
        return self.proprietaire, creer_compte()

<<<<<<< Updated upstream
    def test_trois_cni_sans_economie_refusees(self):
        # 3 CNI = 9 000 à l'unité, moins que le pack : ni proposé, ni accepté
=======
    def test_deux_permis_du_meme_proprietaire(self):
        # Différents permis : 2 × 7 000 = 14 000 à l'unité, 2 × 5 500 = 11 000 en pack
        _, inventeur = self.autre_proprietaire()
        ids = [self.dossier_accorde(f'PD-{i}', inventeur, 'PERMIS') for i in range(2)]
        lot = self.creer(ids).json()
        self.assertEqual((Decimal(lot['montant_recompense']), Decimal(lot['montant_inventeur']),
                          Decimal(lot['part_police']), Decimal(lot['commission_klata'])), (11000, 8800, 1100, 1100))

    def test_plafond_de_quinze_mille(self):
        # 2 cartes bancaires et un passeport : 30 000 à l'unité, 24 000 en pack, plafonné à 15 000
        _, inventeur = self.autre_proprietaire()
        ids = [self.dossier_accorde(f'CB-{i}', inventeur, 'CARTE_BANCAIRE') for i in range(2)]
        ids.append(self.dossier_accorde('PA-0', inventeur, 'PASSEPORT'))
        proposition = self.client_proprietaire.get('/api/v1/transaction/packs/propositions/').json()[0]
        self.assertEqual((proposition['montant_pack'], proposition['economie']), (15000, 15000))
        lot = self.creer(ids).json()
        self.assertEqual((Decimal(lot['montant_recompense']), Decimal(lot['montant_inventeur']),
                          Decimal(lot['part_police']), Decimal(lot['commission_klata'])), (15000, 12000, 1500, 1500))

    def test_un_pack_par_inventeur(self):
        # Le même propriétaire : 2 cartes bancaires trouvées par A, 2 permis par B -> deux packs séparés
        _, inventeur_a = self.autre_proprietaire()
        inventeur_b = creer_compte()
        cartes = [self.dossier_accorde(f'CA-{i}', inventeur_a, 'CARTE_BANCAIRE') for i in range(2)]
        permis = [self.dossier_accorde(f'PB-{i}', inventeur_b, 'PERMIS') for i in range(2)]
        propositions = self.client_proprietaire.get('/api/v1/transaction/packs/propositions/').json()
        montants = sorted((sorted(p['dossiers']), p['montant_pack']) for p in propositions)
        self.assertEqual(montants, sorted([(sorted(cartes), 15000), (sorted(permis), 11000)]))
        self.assertEqual(self.creer(cartes + permis).status_code, 400)

    # --- Pack avantageux seulement -------------------------------------------------

    def sans_prix_en_pack(self):
        TypeDocument.objects.filter(nom='CNI').update(prix_pack=0)

    def test_sans_economie_refuse(self):
        # Prix en pack non réglé : les CNI comptent à leur tarif unitaire, le pack n'apporte rien
        self.sans_prix_en_pack()
>>>>>>> Stashed changes
        proprietaire, inventeur = self.autre_proprietaire()
        ids = [self.dossier_accorde(f'CN-{i}', inventeur) for i in range(3)]
        self.assertEqual(self.client_proprietaire.get('/api/v1/transaction/packs/propositions/').json(), [])
        reponse = self.creer(ids)
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("Le pack ne vous fait rien économiser sur ces pièces", reponse.json()['erreur'])
        self.assertFalse(Lot.objects.filter(perdant=proprietaire).exists())

<<<<<<< Updated upstream
    def test_cinq_cni_toujours_sans_economie(self):
        # 5 CNI = 15 000 à l'unité, exactement le prix du pack : pas d'économie
        _, inventeur = self.autre_proprietaire()
        ids = [self.dossier_accorde(f'CQ-{i}', inventeur) for i in range(5)]
        self.assertEqual(self.client_proprietaire.get('/api/v1/transaction/packs/propositions/').json(), [])
        self.assertEqual(self.creer(ids).status_code, 400)

    def test_deux_passeports_et_une_cni_avantageux(self):
        # 10 000 + 10 000 + 3 000 = 23 000 à l'unité : le pack fait économiser 8 000
        _, inventeur = self.autre_proprietaire()
        ids = [self.dossier_accorde(f'PQ-{i}', inventeur, 'PASSEPORT') for i in range(2)]
        ids.append(self.dossier_accorde('CQ-0', inventeur))
=======
    def test_deux_cni_avantageuses(self):
        _, inventeur = self.autre_proprietaire()
        ids = [self.dossier_accorde(f'CQ-{i}', inventeur) for i in range(2)]
>>>>>>> Stashed changes
        self.assertEqual(len(self.client_proprietaire.get('/api/v1/transaction/packs/propositions/').json()), 1)
        self.assertEqual(self.creer(ids).status_code, 201)

    # --- Pourboire dans un pack ----------------------------------------------------

    def ajouter_pourboire(self, dossier_id, montant):
        from transaction import services
        services.appliquer_pourboire(Transaction.objects.get(pk=dossier_id), montant)

    def test_pourboire_garde_dans_le_pack(self):
        self.ajouter_pourboire(self.dossiers[0], 2000)
        propositions = self.client_proprietaire.get('/api/v1/transaction/packs/propositions/').json()
        # Les deux montants comprennent le pourboire : la comparaison reste juste
        self.assertEqual((propositions[0]['montant_pack'], propositions[0]['montant_unitaire_total']),
<<<<<<< Updated upstream
                         (17000, 22000))
        self.assertEqual((propositions[0]['pourboires'], propositions[0]['economie']), (2000, 5000))
=======
                         (12500, 15000))
        self.assertEqual((propositions[0]['pourboires'], propositions[0]['economie']), (2000, 2500))
>>>>>>> Stashed changes

        lot = self.creer().json()
        self.assertEqual(Decimal(lot['montant_recompense']), 12500)
        self.assertEqual(Decimal(lot['montant_inventeur']), 10400)
        self.assertEqual(Decimal(lot['part_police']), 1050)
        self.assertEqual(Decimal(lot['commission_klata']), 1050)
        self.assertEqual(lot['part_klata_brute'], '2100.00')
        avec, sans = Transaction.objects.get(pk=self.dossiers[0]), Transaction.objects.get(pk=self.dossiers[1])
        # Le dossier au pourboire porte 2 000 de plus que sa part du pack, police et KLATA inchangées
        recompense, commission, police, part = pack.repartir(10500, 1050, [2500, 2500, 5500], 1050)[0]
        self.assertEqual((avec.montant_recompense, avec.montant_inventeur), (recompense + 2000, part + 2000))
        self.assertEqual((avec.commission_klata, avec.part_police), (commission, police))
        self.assertEqual(avec.pourboire, 2000)
        for dossier in (avec, sans):
            self.assertEqual(dossier.commission_klata + dossier.part_police + dossier.montant_inventeur,
                             dossier.montant_recompense)

        # Paiement : le montant attendu est le prix du pack plus le pourboire
        paiement = self.client_proprietaire.post(f"/api/v1/transaction/packs/{lot['id']}/payer/")
        self.assertEqual(Decimal(paiement.json()['montant']), 12500)
        reference = ReferencePaiement.objects.get(lot_id=lot['id'])
        self.assertEqual(reference.montant, 12500)
        reponse = APIClient().post(URL_WEBHOOK, {'reference': reference.reference, 'statut': 'SUCCESS',
                                                 'montant': '12500.00'},
                                   format='json', HTTP_X_GENIUS_WEBHOOK_TOKEN=JETON_WEBHOOK)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        dossiers = Transaction.objects.filter(pk__in=self.dossiers)
        self.assertTrue(all(d.statut == 'en_sequestre' for d in dossiers))
        self.assertEqual(sum(d.montant_inventeur for d in dossiers), 10400)
        self.assertEqual(sum(d.montant_recompense for d in dossiers), 12500)

    def test_dissolution_rend_le_pourboire(self):
        self.ajouter_pourboire(self.dossiers[0], 2000)
        avant = Transaction.objects.get(pk=self.dossiers[0])
        lot_id = self.creer().json()['id']
        pack.dissoudre_lot(Lot.objects.get(pk=lot_id))
        apres = Transaction.objects.get(pk=self.dossiers[0])
        self.assertEqual((apres.montant_recompense, apres.montant_inventeur, apres.pourboire),
                         (avant.montant_recompense, avant.montant_inventeur, 2000))
<<<<<<< Updated upstream
        self.assertEqual(apres.montant_recompense, 5000)  # CNI à 3 000 + 2 000 de pourboire
=======
        self.assertEqual(apres.montant_recompense, 5000)
>>>>>>> Stashed changes
        # De retour à l'unité, le pourboire se modifie de nouveau normalement
        self.ajouter_pourboire(self.dossiers[0], 0)
        self.assertEqual(Transaction.objects.get(pk=self.dossiers[0]).montant_recompense, 3000)

    def test_pourboire_ne_rend_pas_le_pack_avantageux(self):
<<<<<<< Updated upstream
        # 3 CNI + 3 000 de pourboire = 12 000, et 9 000 hors pourboire : pas de pack
=======
        # 3 CNI sans prix en pack + 3 000 de pourboire : 9 000 hors pourboire dans les deux cas, pas de pack
        self.sans_prix_en_pack()
>>>>>>> Stashed changes
        _, inventeur = self.autre_proprietaire()
        ids = [self.dossier_accorde(f'CP-{i}', inventeur) for i in range(3)]
        self.ajouter_pourboire(ids[0], 3000)
        self.assertEqual(self.client_proprietaire.get('/api/v1/transaction/packs/propositions/').json(), [])
        self.assertEqual(self.creer(ids).status_code, 400)


class PortefeuilleTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        Transaction.objects.update(statut='libere')  # récompense de 2 500 FCFA libérée
        # Pièce d'identité fournie : exigée avant toute demande de retrait
        from compte.models import Compte
        Compte.objects.filter(pk=self.inventeur.pk).update(
            piece_identite_recto='pieces_identite/r.png', piece_identite_verso='pieces_identite/v.png')
        self.inventeur.refresh_from_db()

    def test_solde_et_retrait(self):
        solde = self.client_inventeur.get('/api/v1/transaction/portefeuille/').json()
        self.assertEqual(Decimal(solde['disponible']), 2500)
        # Numéro du compte, saisi avec des espaces : normalisé, aucun code demandé
        tel = self.inventeur.telephone
        reponse = self.client_inventeur.post('/api/v1/transaction/retraits/', {
<<<<<<< Updated upstream
            'montant': '2000', 'operateur': 'wave', 'telephone': f'{tel[:4]} {tel[4:6]} {tel[6:8]} {tel[8:]}',
=======
            'montant': '1500', 'operateur': 'wave', 'telephone': f'{tel[:4]} {tel[4:6]} {tel[6:8]} {tel[8:]}',
>>>>>>> Stashed changes
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(Decimal(self.client_inventeur.get('/api/v1/transaction/portefeuille/').json()['disponible']), 500)

    def test_solde_insuffisant_et_minimum(self):
        donnees = {'operateur': 'orange', 'telephone': '+2250711223344'}
        self.assertEqual(self.client_inventeur.post('/api/v1/transaction/retraits/', {**donnees, 'montant': '3000'},
                                                    format='json').status_code, 400)
        self.assertEqual(self.client_inventeur.post('/api/v1/transaction/retraits/', {**donnees, 'montant': '100'},
                                                    format='json').status_code, 400)

    def test_rejet_rend_le_montant(self):
        from transaction import portefeuille
        retrait = portefeuille.demander_retrait(self.inventeur, 2500, 'mtn', self.inventeur.telephone)
        portefeuille.rejeter(retrait, creer_compte(is_staff=True), "numéro incorrect")
        self.assertEqual(portefeuille.solde(self.inventeur)['disponible'], 2500)
        self.assertEqual(Retrait.objects.get().statut, 'rejete')

    def test_retraits_prives(self):
        self.client_inventeur.post('/api/v1/transaction/retraits/', {
            'montant': '1000', 'operateur': 'wave', 'telephone': '+2250711223344'}, format='json')
        self.assertEqual(self.client_perdant.get('/api/v1/transaction/retraits/').json()['count'], 0)


class TemoignageTestCase(DossierTestCase):

    def publier(self, client, **donnees):
        return client.post('/api/v1/temoignages/', {'dossier': self.transaction.pk, 'note': 5,
                                                 'texte': 'Merci !', **donnees}, format='json')

    def test_avis_apres_restitution_seulement(self):
        self.assertEqual(self.publier(self.client_perdant).status_code, 400)
        Transaction.objects.update(statut='libere')
        self.perdant.first_name, self.perdant.last_name = 'Aya', 'Kouassi'
        self.perdant.save()
        reponse = self.publier(self.client_perdant)
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.json()['role'], 'PROPRIETAIRE')
        # Un seul avis par personne et par dossier
        self.assertEqual(self.publier(self.client_perdant).status_code, 400)
        # Liste publique : nom abrégé
        avis = APIClient().get('/api/v1/temoignages/').json()['results'][0]
        self.assertEqual(avis['nom'], 'Aya K.')
        self.assertNotIn('telephone', avis)
        self.assertTrue(self.client_perdant.get(self.url).json()['temoignage_laisse'])

    def test_etranger_au_dossier_refuse(self):
        Transaction.objects.update(statut='libere')
        self.assertEqual(self.publier(self.client_pour(creer_compte())).status_code, 400)

    def test_note_entre_1_et_5(self):
        Transaction.objects.update(statut='libere')
        self.assertEqual(self.publier(self.client_inventeur, note=6).status_code, 400)

    def test_statistiques(self):
        Transaction.objects.update(statut='libere')
        self.publier(self.client_perdant, note=4)
        self.publier(self.client_inventeur, note=5)
        self.assertEqual(APIClient().get('/api/v1/temoignages/statistiques/').json(), {'moyenne': 4.5, 'nombre': 2})


class ConfigurationPackTestCase(BaseTestCase):
    """Validation de la règle du pack au démarrage (fonction appelée par settings)."""

    def test_valeurs_par_defaut(self):
        from klata.settings import config_pack
        self.assertEqual(config_pack({}), {'PACK_MIN_DOCUMENTS': 2, 'PACK_PLAFOND': 15000, 'PACK_TAUX_POLICE': 10,
                                           'PACK_TAUX_KLATA': 10})

    def test_anciennes_variables_refusees(self):
        from django.core.exceptions import ImproperlyConfigured

        from klata.settings import config_pack
        for nom in ('PACK_COMMISSION_TAUX', 'PACK_PART_POLICE_TAUX', 'PACK_PRIX', 'PACK_PART_POLICE',
                    'PACK_COMMISSION_KLATA'):
            with self.subTest(nom=nom), self.assertRaises(ImproperlyConfigured) as erreur:
                config_pack({nom: '1500'})
            self.assertIn(nom, str(erreur.exception))
            self.assertIn('PACK_PLAFOND', str(erreur.exception))

    def test_valeurs_invalides_refusees(self):
        from django.core.exceptions import ImproperlyConfigured

        from klata.settings import config_pack
        for environ in ({'PACK_MIN_DOCUMENTS': '1'}, {'PACK_PLAFOND': '0'}, {'PACK_PLAFOND': '-5'},
                        {'PACK_PLAFOND': '15000.5'}, {'PACK_PLAFOND': 'abc'}, {'PACK_TAUX_KLATA': '95'},
                        {'PACK_TAUX_POLICE': '-1'}):
            with self.subTest(environ=environ), self.assertRaises(ImproperlyConfigured):
                config_pack(environ)
        self.assertEqual(config_pack({'PACK_MIN_DOCUMENTS': '3'})['PACK_MIN_DOCUMENTS'], 3)
