"""
Préparation de données pour les tests de bout en bout, dans la base du backend
de test (même fichier que e2e/backend.py : E2E_DB, sinon le fichier temporaire).
Appelé par les tests Playwright pendant que le serveur tourne ; écrit le
résultat en JSON sur la sortie standard.

  python e2e/donnees.py tarif CARTE_BANCAIRE 12340 1100 900
      Change la grille d'un type de document ; renvoie l'ancienne.
  python e2e/donnees.py compte +2250700000001
      Compte vérifié, prêt à se connecter par SMS.
  python e2e/donnees.py pack +225PROPRIETAIRE +225INVENTEUR CNI,CNI,PERMIS [POURBOIRE]
      Pièces trouvées par l'inventeur, réclamées par le propriétaire, accès
      accordé, non payées. Le pourboire éventuel est posé sur la première,
      comme après un paiement unitaire commencé puis abandonné.
"""
import json
import os
import sys
import tempfile
from datetime import date
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / 'backend'
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)

base = Path(os.environ.get('E2E_DB') or Path(tempfile.gettempdir()) / 'klata_e2e.sqlite3')
if not base.exists():
    sys.exit(f"Base de test introuvable : {base} (le backend de test est-il démarré ?)")

os.environ.update({
    'DJANGO_SETTINGS_MODULE': 'klata.settings',
    'DB_NAME': str(base),
    'DEBUG': 'True',
    'GENIUS_PAY_MODE': 'simulation',
    'PYTHONUTF8': '1',
})

import django  # noqa: E402

django.setup()

from compte.models import Compte  # noqa: E402
from document.models import DeclarationDecouverte, DeclarationPerte, TypeDocument  # noqa: E402
from transaction import services  # noqa: E402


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


def pack(tel_proprietaire, tel_inventeur, types, pourboire=0):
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
        services.repondre_acces(dossier.pk, inventeur, True)
        dossiers.append(dossier.pk)
    if int(pourboire):
        from transaction.models import Transaction
        services.appliquer_pourboire(Transaction.objects.get(pk=dossiers[0]), int(pourboire))
    return {'dossiers': dossiers}


COMMANDES = {'tarif': tarif, 'compte': lambda tel: {'id': compte(tel).pk}, 'pack': pack}

if __name__ == '__main__':
    commande, *arguments = sys.argv[1:]
    print(json.dumps(COMMANDES[commande](*arguments)))
