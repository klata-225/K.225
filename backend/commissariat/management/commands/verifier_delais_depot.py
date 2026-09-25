from django.core.management.base import BaseCommand

from transaction.services import traiter_delais_depot


class Command(BaseCommand):
    help = (
        "Rappelle aux personnes qui ont trouvé une pièce de la déposer avant l'échéance, "
        "et rembourse le propriétaire quand le délai de dépôt est dépassé. "
        "À planifier toutes les 15 minutes (cron ou Planificateur de tâches Windows)."
    )

    def handle(self, *args, **options):
        rappels, remboursements = traiter_delais_depot()
        self.stdout.write(f"{rappels} rappel(s) envoyé(s), {remboursements} dossier(s) remboursé(s).")
