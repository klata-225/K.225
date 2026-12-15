"""
Préparation de données pour les tests de bout en bout, dans la base du backend
de test (celle de e2e/backend.py : E2E_DB, fichiers dans E2E_MEDIA, tous deux
choisis par playwright.config.ts). Appelé par les tests Playwright pendant que
le serveur tourne ; écrit le résultat en JSON sur la sortie standard.

Seuls les états de départ sont préparés ici, par les services du backend (les
mêmes règles que l'API) ; ce que le test vérifie se fait à l'écran.

  tarif CARTE_BANCAIRE 12340 1100 900
      Change la grille d'un type de document ; renvoie l'ancienne.
  compte +2250700000001
      Compte vérifié, prêt à se connecter par SMS.
  pack +225PROPRIETAIRE +225INVENTEUR CNI,PERMIS,PASSEPORT [POURBOIRE]
      Pièces trouvées par l'inventeur, réclamées par le propriétaire, accès
      accordé, non payées. Le pourboire éventuel est posé sur la première,
      comme après un paiement unitaire commencé puis abandonné.
  demande +225PROPRIETAIRE +225INVENTEUR CNI [accorde]
      Une pièce réclamée, en attente de l'accord de l'inventeur (ou accordée).
  lot +225PROPRIETAIRE +225INVENTEUR CNI,PERMIS,PASSEPORT
      Comme « pack », puis le pack est créé (non payé).
  agent +225AGENT ABJ-03
      Agent du poste indiqué, prêt à se connecter avec son matricule
      (renvoyé) et le mot de passe MOT_DE_PASSE_AGENT.
  agent_provisoire E2E-001 MotDePasse
      Donne à l'agent ce mot de passe provisoire, comme l'administration
      (à changer à la connexion suivante).
  garde +225AGENT +225PROPRIETAIRE +225INVENTEUR CNI,PERMIS
      Pièces payées (paiement simulé) puis déposées au poste de l'agent ;
      renvoie leurs codes de retrait.
  gain +225INVENTEUR +225PROPRIETAIRE ABJ-30
      Une pièce trouvée par l'inventeur, rendue à son propriétaire au poste
      indiqué : la récompense est libérée sur son solde.
  identite +225COMPTE
      Pièce d'identité (recto, verso) ajoutée au compte et vérifiée.
  consentement +225COMPTE 2025-01
      Accord aux CGU d'une version donnée enregistré pour ce compte.
  decouverte +225INVENTEUR "NOM SUR LA PIECE" "Lieu"
      Une pièce trouvée (CNI), annonce payée, visible dans la recherche.
"""
import base64
import json
import os
import sys
from datetime import date
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / 'backend'
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)

if not os.environ.get('E2E_DB'):
    sys.exit("E2E_DB absent : lancez les tests avec Playwright (playwright.config.ts choisit la base de l'exécution).")
base = Path(os.environ['E2E_DB'])
if not base.exists():
    sys.exit(f"Base de test introuvable : {base} (le backend de test est-il démarré ?)")

os.environ.update({
    'DJANGO_SETTINGS_MODULE': 'klata.settings',
    # Même base SQLite que e2e/backend.py, même si le .env local choisit PostgreSQL
    'DB_ENGINE': 'sqlite',
    'DB_NAME': str(base),
    'DEBUG': 'True',
    'PAIEMENT_MODE': 'simulation',
    'SMS_BACKEND': 'console',
    'PYTHONUTF8': '1',
})

import django  # noqa: E402

django.setup()

from django.conf import settings  # noqa: E402

if os.environ.get('E2E_MEDIA'):
    settings.MEDIA_ROOT = Path(os.environ['E2E_MEDIA'])

from django.core.files.base import ContentFile  # noqa: E402

from commissariat.models import Agent, Commissariat  # noqa: E402
from compte.models import Compte  # noqa: E402
from document.models import DeclarationDecouverte, DeclarationPerte, TypeDocument  # noqa: E402
from transaction import services  # noqa: E402

# Petite image PNG valide (pièces d'identité, photos de dépôt)
PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
)


def compte(telephone, **extra):
    existant = Compte.objects.filter(telephone=telephone).first()
    return existant or Compte.objects.create_user(telephone=telephone, is_verified=True, **extra)


def tarif(nom, recompense, police, commission):
    type_doc = TypeDocument.objects.get(nom=nom)
    avant = {'recompense': int(type_doc.montant_recompense), 'police': int(type_doc.part_police),
             'commission': int(type_doc.commission_klata)}
    type_doc.montant_recompense, type_doc.part_police, type_doc.commission_klata = (
        int(recompense), int(police), int(commission))
    type_doc.full_clean()
    type_doc.save()
    return avant


def _dossiers(tel_proprietaire, tel_inventeur, types, accorder=True):
    proprietaire = compte(tel_proprietaire, first_name='Aya', last_name='Kouame')
    inventeur = compte(tel_inventeur, first_name='Amadou', last_name='Diallo')
    dossiers = []
    for i, nom in enumerate(types.split(',')):
        type_doc = TypeDocument.objects.get(nom=nom)
        numero = f"E2E{tel_proprietaire[-4:]}{tel_inventeur[-4:]}{i}"
        decouverte = DeclarationDecouverte.objects.create(
            inventeur=inventeur, type_document=type_doc, nom_sur_document='KOUAME AYA MARIE',
            numero_document=numero, date_decouverte=date(2026, 9, 2), lieu_decouverte='Cocody',
            frais_payes=True,
        )
        perte = DeclarationPerte.objects.create(
            perdant=proprietaire, type_document=type_doc, nom_proprietaire='KOUAME AYA MARIE',
            numero_document=numero, date_perte=date(2026, 9, 1), lieu_perte='Plateau', numero_verifie=True,
        )
        dossier = services.reclamer(proprietaire, decouverte, perte=perte)
        if accorder:
            services.repondre_acces(dossier.pk, inventeur, True)
        dossiers.append(dossier.pk)
    return dossiers


def pack(tel_proprietaire, tel_inventeur, types, pourboire=0):
    dossiers = _dossiers(tel_proprietaire, tel_inventeur, types)
    if int(pourboire):
        from transaction.models import Transaction
        services.appliquer_pourboire(Transaction.objects.get(pk=dossiers[0]), int(pourboire))
    return {'dossiers': dossiers}


def demande(tel_proprietaire, tel_inventeur, type_doc, etat='attente'):
    return {'dossiers': _dossiers(tel_proprietaire, tel_inventeur, type_doc, accorder=etat == 'accorde')}


def lot(tel_proprietaire, tel_inventeur, types):
    from transaction.pack import creer_lot
    dossiers = _dossiers(tel_proprietaire, tel_inventeur, types)
    nouveau = creer_lot(Compte.objects.get(telephone=tel_proprietaire), dossiers)
    return {'dossiers': dossiers, 'lot': nouveau.pk}


# Même valeur que MOT_DE_PASSE_AGENT dans outils.ts
MOT_DE_PASSE_AGENT = 'E2E-Guichet-2026'


def agent(telephone, code_poste):
    poste = Commissariat.objects.get(code=code_poste)
    titulaire = compte(telephone)
    existant = Agent.objects.filter(compte=titulaire).first()
    if not existant:
        existant = Agent.objects.create(
            compte=titulaire, matricule=f"E2E-{telephone[-8:]}", nom='Agent de test',
            grade=Agent._meta.get_field('grade').choices[0][0], commissariat=poste,
            mot_de_passe_provisoire=False,
        )
        titulaire.set_password(MOT_DE_PASSE_AGENT)
        titulaire.save(update_fields=['password'])
    return {'agent': existant.pk, 'matricule': existant.matricule, 'poste': poste.code, 'libelle': poste.libelle}


def agent_provisoire(matricule, mot_de_passe):
    from commissariat import connexion
    gardien = Agent.objects.get(matricule=matricule)
    connexion.definir_mot_de_passe_provisoire(gardien, mot_de_passe)
    return {'agent': gardien.pk}


def _payer(dossier_id, reference):
    """Paiement simulé reçu : la récompense passe en séquestre (codes DEP et RET)."""
    from transaction.models import Transaction
    dossier = Transaction.objects.get(pk=dossier_id)
    services._mettre_en_sequestre(dossier, reference)
    dossier.refresh_from_db()
    return dossier


def garde(tel_agent, tel_proprietaire, tel_inventeur, types):
    from commissariat import services as guichet
    gardien = Agent.objects.get(compte__telephone=tel_agent)
    pieces = []
    for dossier_id in _dossiers(tel_proprietaire, tel_inventeur, types):
        dossier = _payer(dossier_id, f"E2E-{dossier_id}")
        depot = guichet.deposer(gardien, dossier.code_depot, 'bon', 'C00000000001',
                                photo=ContentFile(PNG, name='depot.png'))
        pieces.append({'dossier': dossier.pk, 'depot': depot.pk, 'retrait': dossier.code_retrait,
                       'type': dossier.declaration_decouverte.type_document.nom})
    return {'pieces': pieces}


def gain(tel_inventeur, tel_proprietaire, code_poste):
    from commissariat import services as guichet
    gardien = Agent.objects.get(pk=agent(f"+225079900{code_poste[-2:]}00", code_poste)['agent'])
    piece = garde(gardien.compte.telephone, tel_proprietaire, tel_inventeur, 'CNI')['pieces'][0]
    depot = guichet.ouvrir_restitution(gardien, piece['retrait'])
    depot = guichet.valider_restitution(gardien, depot.pk, 'C00000000002')
    guichet.signer_decharge(Compte.objects.get(telephone=tel_proprietaire), depot.jeton_decharge)
    guichet.confirmer_restitution(gardien, depot.pk)
    from transaction.portefeuille import solde
    return {'disponible': int(solde(Compte.objects.get(telephone=tel_inventeur))['disponible'])}


def identite(telephone):
    titulaire = compte(telephone)
    titulaire.piece_identite_recto.save('recto.png', ContentFile(PNG), save=False)
    titulaire.piece_identite_verso.save('verso.png', ContentFile(PNG), save=False)
    titulaire.identite_verifiee = True
    titulaire.save()
    return {'id': titulaire.pk}


def consentement(telephone, version):
    from compte.models.consentement import Consentement
    titulaire = compte(telephone, first_name='Aya', last_name='Kouame')
    Consentement.objects.create(compte=titulaire, version=version)
    return {'id': titulaire.pk, 'courante': settings.CGU_VERSION}


def decouverte(tel_inventeur, nom, lieu):
    inventeur = compte(tel_inventeur, first_name='Amadou', last_name='Diallo')
    piece = DeclarationDecouverte.objects.create(
        inventeur=inventeur, type_document=TypeDocument.objects.get(nom='CNI'), nom_sur_document=nom,
        numero_document="", date_decouverte=date(2026, 9, 2), lieu_decouverte=lieu,
        frais_payes=True,
    )
    return {'id': piece.pk}


COMMANDES = {
    'tarif': tarif, 'compte': lambda tel: {'id': compte(tel).pk}, 'pack': pack, 'demande': demande, 'lot': lot,
    'agent': agent, 'agent_provisoire': agent_provisoire, 'garde': garde, 'gain': gain, 'identite': identite, 'consentement': consentement,
    'decouverte': decouverte,
}

if __name__ == '__main__':
    commande, *arguments = sys.argv[1:]
    print(json.dumps(COMMANDES[commande](*arguments)))
