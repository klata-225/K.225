from django.test import override_settings

from document.models import DeclarationDecouverte, DeclarationPerte
from notification.models.notification import Notification
from tests.base_testcase import BaseTestCase
from tests.support.factories import creer_compte, creer_decouverte, creer_perte
from transaction.models.transaction import Transaction

URL = '/api/v1/transaction/transactions/'


class DemandeAccesTestCase(BaseTestCase):
    """Circuit « C'est ma pièce » → accès accordé ou refusé → paiement."""

    def setUp(self):
        self.proprietaire = creer_compte()
        self.inventeur = creer_compte()
        self.decouverte = creer_decouverte(self.inventeur, photo_document='documents_trouves/photo.jpg')
        self.client_proprietaire = self.client_pour(self.proprietaire)
        self.client_inventeur = self.client_pour(self.inventeur)

    def infos(self, **champs):
        valeurs = {
            'nom_proprietaire': 'Kouassi Aya Marie',
            'date_naissance': '1995-05-15',
            'lieu_naissance': 'Abidjan',
            'date_perte': '2026-09-01',
            'lieu_perte': 'Plateau',
            'description_perte': 'Dans un gbaka entre Adjamé et Plateau.',
        }
        valeurs.update(champs)
        return valeurs

    def reclamer(self, client=None, **donnees):
        client = client or self.client_proprietaire
        return client.post(f'{URL}reclamer/', {'decouverte': self.decouverte.pk, **donnees}, format='json')

    def test_reclamation_avec_infos(self):
        reponse = self.reclamer(**self.infos())
        self.assertEqual(reponse.status_code, 201, reponse.content)
        dossier = reponse.json()
        self.assertEqual(dossier['statut_acces'], 'demande')
        self.assertEqual(dossier['role'], 'perdant')
        self.assertEqual(dossier['score_correspondance'], 70)
        # La perte est créée et rattachée au demandeur
        perte = DeclarationPerte.objects.get(pk=dossier['declaration_perte'])
        self.assertEqual(perte.perdant, self.proprietaire)
        # La personne qui a trouvé la pièce est prévenue
        self.assertTrue(Notification.objects.filter(destinataire=self.inventeur, type_notif='ACCES').exists())

    def test_reclamation_avec_sa_declaration(self):
        perte = creer_perte(self.proprietaire)
        reponse = self.reclamer(declaration_perte=perte.pk)
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.json()['score_correspondance'], 100)

    def test_declaration_d_un_autre_refusee(self):
        perte = creer_perte(creer_compte())
        self.assertEqual(self.reclamer(declaration_perte=perte.pk).status_code, 400)

    def test_infos_obligatoires(self):
        reponse = self.reclamer()
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('nom_proprietaire', reponse.json()['champs'])

    def test_nom_complet_exige(self):
        self.assertEqual(self.reclamer(**self.infos(nom_proprietaire='Kouassi')).status_code, 400)

    def test_pas_sa_propre_piece(self):
        self.assertEqual(self.reclamer(self.client_inventeur, **self.infos()).status_code, 400)

    def test_pas_deux_fois(self):
        self.reclamer(**self.infos())
        self.assertEqual(self.reclamer(**self.infos()).status_code, 400)

    @override_settings(RECLAMATIONS_EN_ATTENTE_MAX=1)
    def test_limite_de_demandes_en_attente(self):
        self.reclamer(**self.infos())
        self.decouverte = creer_decouverte(creer_compte(), numero_document='CI-2')
        self.assertEqual(self.reclamer(**self.infos()).status_code, 400)

    def test_photo_cachee_avant_accord(self):
        dossier = self.reclamer(**self.infos()).json()
        detail = dossier['declaration_decouverte_detail']
        self.assertNotIn('photo_document', detail)
        self.assertNotIn('numero_document', detail)
        # La personne qui a trouvé voit ce que le demandeur déclare, sans pièce d'identité
        vu = self.client_inventeur.get(f"{URL}{dossier['id']}/").json()
        self.assertEqual(vu['declaration_perte_detail']['date_naissance'], '1995-05-15')
        self.assertNotIn('piece_identite_recto', vu['declaration_perte_detail'])

    def test_accord(self):
        dossier = self.reclamer(**self.infos()).json()
        reponse = self.client_inventeur.post(f"{URL}{dossier['id']}/accorder_acces/")
        self.assertEqual(reponse.status_code, 200, reponse.content)
        dossier = self.client_proprietaire.get(f"{URL}{dossier['id']}/").json()
        self.assertEqual(dossier['statut_acces'], 'accorde')
        # Avant paiement : numéro masqué et jamais l'original de la photo (aperçu flouté, voir
        # test_correctifs_audit_octobre ; ici le fichier n'existe pas, donc pas d'aperçu)
        detail = dossier['declaration_decouverte_detail']
        self.assertEqual(detail['numero_document'], '••••••877')
        self.assertNotIn('photo.jpg', str(detail['photo_document']))
        self.decouverte.refresh_from_db()
        self.assertEqual(self.decouverte.statut, 'matche')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'match_trouve')

    def test_seul_l_inventeur_repond(self):
        dossier = self.reclamer(**self.infos()).json()
        self.assertEqual(self.client_proprietaire.post(f"{URL}{dossier['id']}/accorder_acces/").status_code, 400)

    def test_accord_refuse_les_autres_demandes(self):
        autre = creer_compte()
        premier = self.reclamer(**self.infos()).json()
        second = self.reclamer(self.client_pour(autre), **self.infos()).json()
        self.client_inventeur.post(f"{URL}{premier['id']}/accorder_acces/")
        self.assertEqual(Transaction.objects.get(pk=second['id']).statut_acces, 'refuse')
        self.assertEqual(self.client_inventeur.post(f"{URL}{second['id']}/accorder_acces/").status_code, 400)
        # La pièce n'est plus réclamable
        self.assertEqual(self.reclamer(self.client_pour(creer_compte()), **self.infos()).status_code, 400)

    def test_refus(self):
        dossier = self.reclamer(**self.infos()).json()
        self.assertEqual(self.client_inventeur.post(f"{URL}{dossier['id']}/refuser_acces/").status_code, 200)
        self.assertEqual(Transaction.objects.get().statut_acces, 'refuse')
        self.decouverte.refresh_from_db()
        self.assertEqual(self.decouverte.statut, 'en_attente')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_recherche')

    def test_pas_de_paiement_sans_accord(self):
        dossier = self.reclamer(**self.infos()).json()
        reponse = self.client_proprietaire.post(f"{URL}{dossier['id']}/initier_sequestre/")
        self.assertEqual(reponse.status_code, 400)

    def test_annulation(self):
        dossier = self.reclamer(**self.infos()).json()
        self.assertEqual(self.client_proprietaire.post(f"{URL}{dossier['id']}/annuler/").status_code, 204)
        self.assertEqual(self.client_proprietaire.get(URL).json()['count'], 0)
        # Pas de nouvelle demande sur la même pièce (évite les SMS en boucle)
        self.assertEqual(self.reclamer(**self.infos()).status_code, 400)

    def test_pas_de_nouvelle_demande_apres_refus(self):
        dossier = self.reclamer(**self.infos()).json()
        self.client_inventeur.post(f"{URL}{dossier['id']}/refuser_acces/")
        self.assertEqual(self.reclamer(**self.infos()).status_code, 400)

    def test_desistement_apres_accord_libere_la_piece(self):
        dossier = self.reclamer(**self.infos()).json()
        self.client_inventeur.post(f"{URL}{dossier['id']}/accorder_acces/")
        self.assertEqual(self.client_proprietaire.post(f"{URL}{dossier['id']}/annuler/").status_code, 204)
        self.decouverte.refresh_from_db()
        self.assertEqual(self.decouverte.statut, 'en_attente')
        self.assertEqual(DeclarationPerte.objects.get().statut, 'en_recherche')
        # La pièce est de nouveau réclamable par quelqu'un d'autre
        self.assertEqual(self.reclamer(self.client_pour(creer_compte()), **self.infos()).status_code, 201)

    def test_pas_d_annulation_pendant_un_paiement(self):
        dossier = self.reclamer(**self.infos()).json()
        self.client_inventeur.post(f"{URL}{dossier['id']}/accorder_acces/")
        self.client_proprietaire.post(f"{URL}{dossier['id']}/initier_sequestre/")
        self.assertEqual(self.client_proprietaire.post(f"{URL}{dossier['id']}/annuler/").status_code, 400)

    def test_piece_indisponible(self):
        DeclarationDecouverte.objects.update(statut='matche')
        self.assertEqual(self.reclamer(**self.infos()).status_code, 400)
