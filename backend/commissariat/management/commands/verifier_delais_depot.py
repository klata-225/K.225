from django.core.management.base import BaseCommand

from transaction.services import traiter_delais_depot, traiter_pieces_oubliees, traiter_reponses_acces


class Command(BaseCommand):
    help = (
        "Délais des dossiers : relance puis libération des demandes d'accès sans réponse, rappels et "
        "remboursements liés au dépôt, annonces jamais réclamées et pièces jamais retirées. "
        "À planifier toutes les 15 minutes (cron ou Planificateur de tâches Windows)."
    )

    def handle(self, *args, **options):
        relances, liberees = traiter_reponses_acces()
        rappels, remboursements = traiter_delais_depot()
        closes, transferes = traiter_pieces_oubliees()
        self.stdout.write(
            f"{relances} relance(s) et {liberees} demande(s) libérée(s) sans réponse ; "
            f"{rappels} rappel(s) de dépôt, {remboursements} dossier(s) remboursé(s) ; "
            f"{closes} annonce(s) close(s), {transferes} pièce(s) transférée(s) à l'administration."
        )
