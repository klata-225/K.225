from django.core.management.base import BaseCommand

from transaction.rapprochement import rapprocher


class Command(BaseCommand):
    help = "Contrôle que les paiements reçus et l'état des dossiers concordent (à lancer chaque nuit)."

    def handle(self, *args, **options):
        ecarts = rapprocher()
        if not ecarts:
            self.stdout.write("Aucun écart.")
        for ecart in ecarts:
            self.stdout.write(f"{ecart['type']} : {ecart['objet']} ({ecart['detail']})")
