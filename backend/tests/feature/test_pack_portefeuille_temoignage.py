from decimal import Decimal

from django.test import override_settings
from rest_framework.test import APIClient

from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from tests.support.scenarios import JETON_WEBHOOK, URL_WEBHOOK, DossierTestCase
from transaction import pack
from transaction.models import Lot, ReferencePaiement, Retrait
from transaction.models.transaction import Transaction

URL = '/api/v1/transaction/transactions/'


class RepartitionTestCase(BaseTestCase):

    def test_repartition_exacte(self):
        for nombre in (3, 4, 7):
            parts = pack.repartir(15000, '0.10', nombre, '0.10')
            self.assertEqual(sum(r for r, _, _, _ in parts), 15000)
            self.assertEqual(sum(c for _, c, _, _ in parts), 1500)
            self.assertEqual(sum(p for _, _, p, _ in parts), 1500)
            self.assertEqual(sum(i for _, _, _, i in parts), 12000)
            for recompense, commission, police, inventeur in parts:
                self.assertEqual(commission + police + inventeur, recompense)


@override_settings(GENIUS_PAY_WEBHOOK_TOKEN=JETON_WEBHOOK)
class PackTestCase(BaseTestCase):
    """3 pièces du même propriétaire trouvées par la même personne : un seul paiement de 15 000 FCFA."""

    def setUp(self):
        self.proprietaire = creer_compte()
        self.inventeur = creer_compte()
        self.client_proprietaire = self.client_pour(self.proprietaire)
        self.client_inventeur = self.client_pour(self.inventeur)
        self.dossiers = [self.dossier_accorde(f'CI-{i}', self.inventeur) for i in range(3)]

    def dossier_accorde(self, numero, inventeur):
        decouverte = creer_decouverte(inventeur, numero_document=numero)
        perte = creer_perte(self.proprietaire, numero_document=numero)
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
        self.assertEqual(Decimal(lot['montant_recompense']), 15000)
        self.assertEqual(Decimal(lot['montant_inventeur']), 12000)
        self.assertEqual(Decimal(lot['part_police']), 1500)
        self.assertEqual(Decimal(lot['commission_klata']), 1500)

        # Une pièce du pack ne se paie pas seule
        self.assertEqual(self.client_proprietaire.post(f'{URL}{self.dossiers[0]}/initier_sequestre/').status_code, 400)

        self.assertEqual(self.client_proprietaire.post(f"/api/v1/transaction/packs/{lot['id']}/payer/").status_code, 200)
        reference = ReferencePaiement.objects.get(lot_id=lot['id']).reference
        reponse = APIClient().post(URL_WEBHOOK, {'reference': reference, 'statut': 'SUCCESS', 'montant': '15000.00'},
                                   format='json', HTTP_X_GENIUS_WEBHOOK_TOKEN=JETON_WEBHOOK)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        dossiers = Transaction.objects.filter(pk__in=self.dossiers)
        self.assertTrue(all(d.statut == 'en_sequestre' and d.code_depot for d in dossiers))
        self.assertEqual(sum(d.montant_inventeur for d in dossiers), 12000)
        # Chaque pièce porte sa part de la police : elle ira au poste qui la rendra
        self.assertEqual([d.part_police for d in dossiers], [500, 500, 500])

    def test_propositions(self):
        url = '/api/v1/transaction/packs/propositions/'
        autre = self.dossier_accorde('CI-X', creer_compte())
        propositions = self.client_proprietaire.get(url).json()
        self.assertEqual(len(propositions), 1)
        self.assertEqual(sorted(propositions[0]['dossiers']), sorted(self.dossiers))
        self.assertNotIn(autre, propositions[0]['dossiers'])
        self.assertEqual(propositions[0]['montant_pack'], 15000)
        # Une fois le pack créé, il n'est plus proposé
        self.creer()
        self.assertEqual(self.client_proprietaire.get(url).json(), [])

    def test_minimum_trois_pieces(self):
        self.assertEqual(self.creer(self.dossiers[:2]).status_code, 400)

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
            self.assertEqual(dossier.montant_recompense, 5000)
            self.assertIsNone(dossier.lot_id)

    def test_desistement_defait_le_pack(self):
        lot_id = self.creer().json()['id']
        self.client_proprietaire.post(f'{URL}{self.dossiers[0]}/annuler/')
        self.assertEqual(Lot.objects.get(pk=lot_id).statut, 'dissous')
        self.assertEqual(Transaction.objects.get(pk=self.dossiers[1]).montant_recompense, 5000)


class PortefeuilleTestCase(DossierTestCase):

    def setUp(self):
        super().setUp()
        Transaction.objects.update(statut='libere')  # récompense de 4 000 FCFA libérée
        # Pièce d'identité fournie : exigée avant toute demande de retrait
        from compte.models import Compte
        Compte.objects.filter(pk=self.inventeur.pk).update(
            piece_identite_recto='pieces_identite/r.png', piece_identite_verso='pieces_identite/v.png')
        self.inventeur.refresh_from_db()

    def test_solde_et_retrait(self):
        solde = self.client_inventeur.get('/api/v1/transaction/portefeuille/').json()
        self.assertEqual(Decimal(solde['disponible']), 4000)
        reponse = self.client_inventeur.post('/api/v1/transaction/retraits/', {
            'montant': '3000', 'operateur': 'wave', 'telephone': '+225 07 11 22 33 44',
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(Decimal(self.client_inventeur.get('/api/v1/transaction/portefeuille/').json()['disponible']), 1000)

    def test_solde_insuffisant_et_minimum(self):
        donnees = {'operateur': 'orange', 'telephone': '+2250711223344'}
        self.assertEqual(self.client_inventeur.post('/api/v1/transaction/retraits/', {**donnees, 'montant': '5000'},
                                                    format='json').status_code, 400)
        self.assertEqual(self.client_inventeur.post('/api/v1/transaction/retraits/', {**donnees, 'montant': '100'},
                                                    format='json').status_code, 400)

    def test_rejet_rend_le_montant(self):
        from transaction import portefeuille
        retrait = portefeuille.demander_retrait(self.inventeur, 4000, 'mtn', '+2250511223344')
        portefeuille.rejeter(retrait, creer_compte(is_staff=True), "numéro incorrect")
        self.assertEqual(portefeuille.solde(self.inventeur)['disponible'], 4000)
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
