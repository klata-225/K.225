from django.core.management.base import BaseCommand, CommandError

from commissariat.journal import verifier_chaine


class Command(BaseCommand):
    help = "Vérifie que le journal d'audit du guichet n'a pas été modifié (chaîne d'empreintes)."

    def handle(self, *args, **options):
        nombre, alteree = verifier_chaine()
        if alteree is not None:
            raise CommandError(f"Journal altéré : la ligne {alteree} ne correspond pas à son empreinte.")
        self.stdout.write(f"Journal intègre : {nombre} acte(s) vérifié(s).")
