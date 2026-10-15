"""
Durée de conservation limitée des données personnelles (loi n° 2013-450) :
passé DUREE_CONSERVATION_JOURS après la fin d'un dossier ou d'une déclaration
close, on efface ce qui n'est plus utile (numéros de pièce, date, lieu et
pays de naissance, photos). On garde ce qui sert aux comptes et aux statistiques :
montants, dates, statuts, type de document.

    python manage.py purger_donnees            # efface
    python manage.py purger_donnees --simuler  # compte seulement
"""
from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from commissariat.models import Depot
from document.apercu import supprimer_apercu
from document.models import DeclarationDecouverte, DeclarationPerte
from transaction.models.transaction import Transaction


def _effacer_photo(fichier):
    if fichier:
        # L'aperçu flouté montré avant paiement part avec la photo
        supprimer_apercu(fichier)
        fichier.delete(save=False)


def purger(avant):
    """Efface les données personnelles des dossiers et déclarations terminés avant `avant`."""
    compteur = {'dossiers': 0, 'pertes': 0, 'decouvertes': 0, 'depots': 0}

    termines = Transaction.objects.filter(
        Q(statut__in=('libere', 'rembourse')) | Q(active=False), updated_at__lt=avant,
    )
    pertes = DeclarationPerte.objects.filter(
        Q(pk__in=termines.values('declaration_perte')) | Q(statut='cloture', updated_at__lt=avant)
        | Q(active=False, updated_at__lt=avant)
    ).exclude(numero_normalise='', date_naissance__isnull=True, lieu_naissance='', pays_naissance__isnull=True)
    decouvertes = DeclarationDecouverte.objects.filter(
        Q(pk__in=termines.values('declaration_decouverte')) | Q(statut='cloture', updated_at__lt=avant)
        | Q(active=False, updated_at__lt=avant)
    )
    depots = Depot.objects.filter(dossier__in=termines).exclude(statut='en_garde')

    compteur['dossiers'] = termines.count()
    for perte in pertes:
        perte.numero_document = ''
        perte.date_naissance = None
        perte.lieu_naissance = ''
        perte.pays_naissance = None
        perte.save(update_fields=['numero_document', 'date_naissance', 'lieu_naissance', 'pays_naissance'])
        compteur['pertes'] += 1
    for decouverte in decouvertes:
        if not (decouverte.numero_document or decouverte.photo_document or decouverte.photo_document_verso):
            continue
        _effacer_photo(decouverte.photo_document)
        _effacer_photo(decouverte.photo_document_verso)
        decouverte.numero_document = ''
        decouverte.photo_document = None
        decouverte.photo_document_verso = None
        decouverte.save(update_fields=['numero_document', 'photo_document', 'photo_document_verso'])
        compteur['decouvertes'] += 1
    for depot in depots:
        if not (depot.numero_piece_deposant or depot.numero_piece_proprietaire or depot.photo_depot):
            continue
        _effacer_photo(depot.photo_depot)
        depot.numero_piece_deposant = ''
        depot.numero_piece_proprietaire = ''
        depot.photo_depot = None
        depot.save(update_fields=['numero_piece_deposant', 'numero_piece_proprietaire', 'photo_depot'])
        compteur['depots'] += 1
    return compteur


class Command(BaseCommand):
    help = "Efface les données personnelles des dossiers terminés après DUREE_CONSERVATION_JOURS (à lancer chaque nuit)."

    def add_arguments(self, parser):
        parser.add_argument('--simuler', action='store_true', help="Compte sans rien effacer.")

    def handle(self, *args, **options):
        avant = timezone.now() - timedelta(days=settings.DUREE_CONSERVATION_JOURS)
        if options['simuler']:
            termines = Transaction.objects.filter(
                Q(statut__in=('libere', 'rembourse')) | Q(active=False), updated_at__lt=avant,
            ).count()
            self.stdout.write(f"{termines} dossier(s) terminé(s) avant le {avant:%d/%m/%Y} seraient purgés.")
            return
        compteur = purger(avant)
        self.stdout.write(
            f"Purgé : {compteur['pertes']} perte(s), {compteur['decouvertes']} découverte(s), "
            f"{compteur['depots']} dépôt(s) ({compteur['dossiers']} dossier(s) terminé(s))."
        )
