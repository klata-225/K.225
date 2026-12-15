"""
Copie les fichiers gardés dans la base (STOCKAGE_FICHIERS=base) vers MEDIA_ROOT,
sous le même nom : à lancer avant de passer sur un serveur avec disque
(STOCKAGE_FICHIERS=disque). Les fichiers déjà présents sur disque sont ignorés.
"""
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand

from base.fichiers import StockagePrive, nom_valide
from base.models import FichierStocke


class Command(BaseCommand):
    help = "Copie les fichiers stockés en base vers MEDIA_ROOT (passage à STOCKAGE_FICHIERS=disque)."

    def handle(self, *args, **options):
        disque = StockagePrive()
        copies = ignores = 0
        for nom in FichierStocke.objects.values_list('nom', flat=True).iterator():
            if not nom_valide(nom) or disque.exists(nom):
                ignores += 1
                continue
            contenu = FichierStocke.objects.values_list('contenu', flat=True).get(nom=nom)
            enregistre = disque.save(nom, ContentFile(bytes(contenu)))
            if enregistre != nom:
                self.stderr.write(f"Nom modifié à l'écriture : {nom} -> {enregistre}")
            copies += 1
        self.stdout.write(f"{copies} fichier(s) copié(s), {ignores} ignoré(s).")
