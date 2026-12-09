"""
Durée de conservation limitée des données personnelles (loi n° 2013-450) :
passé DUREE_CONSERVATION_JOURS après la fin d'un dossier ou d'une déclaration
close, on efface tout ce qui identifie la personne : nom, téléphone de contact,
numéro de pièce, date, lieu et pays de naissance, description, photos de la pièce
et de la pièce d'identité. On garde ce qui sert aux comptes et aux statistiques :
montants, références de paiement, dates, statuts, type de document, commune.

Jamais purgé : une déclaration encore active (non close) ou utilisée par un
dossier en cours, même si un ancien dossier qui la concernait est terminé.

Comptes inactifs depuis la même durée (aucune connexion) et sans argent en jeu
(ni dossier en cours, ni retrait demandé, ni solde) : les photos de leur
pièce d'identité sont supprimées, et la vérification d'identité avec elles.

    python manage.py purger_donnees            # efface
    python manage.py purger_donnees --simuler  # compte seulement
"""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from commissariat.models import Depot
from document.apercu import supprimer_apercu
from document.models import DeclarationDecouverte, DeclarationPerte
from transaction.models.transaction import Transaction


def _effacer_photo(fichier):
    """Supprime le fichier du stockage (pas seulement la référence en base)."""
    if fichier:
        # L'aperçu flouté montré avant paiement part avec la photo
        supprimer_apercu(fichier)
        fichier.delete(save=False)


def _a_des_donnees(declaration, champs, photos):
    return any(getattr(declaration, champ) for champ in champs + photos)


def effacer_perte(perte):
    """Efface les données personnelles d'une déclaration de perte. Renvoie False s'il n'y avait rien."""
    if not _a_des_donnees(perte, ['nom_proprietaire', 'telephone_contact', 'numero_document', 'date_naissance',
                                  'lieu_naissance', 'pays_naissance_id', 'description_perte', 'info_complementaire'],
                          ['piece_identite_recto', 'piece_identite_verso']):
        return False
    _effacer_photo(perte.piece_identite_recto)
    _effacer_photo(perte.piece_identite_verso)
    perte.nom_proprietaire = ''
    perte.telephone_contact = ''
    perte.numero_document = ''
    perte.date_naissance = None
    perte.lieu_naissance = ''
    perte.pays_naissance = None
    perte.description_perte = ''
    perte.info_complementaire = ''
    perte.piece_identite_recto = None
    perte.piece_identite_verso = None
    perte.save(update_fields=['nom_proprietaire', 'telephone_contact', 'numero_document', 'date_naissance',
                              'lieu_naissance', 'pays_naissance', 'description_perte', 'info_complementaire',
                              'piece_identite_recto', 'piece_identite_verso'])
    return True


def effacer_decouverte(decouverte):
    """Efface ce qui identifie le propriétaire d'une pièce trouvée. Renvoie False s'il n'y avait rien."""
    if not _a_des_donnees(decouverte, ['nom_sur_document', 'numero_document', 'date_naissance', 'description',
                                       'info_complementaire'],
                          ['photo_document', 'photo_document_verso']):
        return False
    _effacer_photo(decouverte.photo_document)
    _effacer_photo(decouverte.photo_document_verso)
    decouverte.nom_sur_document = ''
    decouverte.numero_document = ''
    decouverte.date_naissance = None
    decouverte.description = ''
    decouverte.info_complementaire = ''
    decouverte.photo_document = None
    decouverte.photo_document_verso = None
    decouverte.save(update_fields=['nom_sur_document', 'numero_document', 'date_naissance', 'description',
                                   'info_complementaire', 'photo_document', 'photo_document_verso'])
    return True


def effacer_identite_compte(compte):
    """Supprime les photos de pièce d'identité du compte ; la vérification d'identité tombe avec elles."""
    if not (compte.piece_identite_recto or compte.piece_identite_verso):
        return False
    _effacer_photo(compte.piece_identite_recto)
    _effacer_photo(compte.piece_identite_verso)
    compte.piece_identite_recto = None
    compte.piece_identite_verso = None
    compte.identite_verifiee = False
    compte.identite_verifiee_le = None
    compte.save(update_fields=['piece_identite_recto', 'piece_identite_verso', 'identite_verifiee',
                               'identite_verifiee_le'])
    return True


def _encore_actives(modele, champ_dossier):
    """
    Déclarations à ne jamais purger : non closes (active et pas « cloture »),
    ou utilisées par un dossier en cours (demande ou accès accordé, pas terminé).
    """
    from transaction.services import dossiers_actifs_sur
    en_cours = dossiers_actifs_sur(**{f'{champ_dossier}__isnull': False}).values(champ_dossier)
    return modele.objects.filter(Q(active=True) & ~Q(statut='cloture') | Q(pk__in=en_cours))


def comptes_sans_activite(avant):
    """Comptes sans connexion depuis `avant` (ou jamais connectés et créés avant), sans argent en jeu."""
    from transaction.portefeuille import argent_en_jeu
    inactifs = get_user_model().objects.filter(
        Q(last_login__lt=avant) | Q(last_login__isnull=True, date_joined__lt=avant),
    ).exclude(
        Q(piece_identite_recto='') | Q(piece_identite_recto__isnull=True),
        Q(piece_identite_verso='') | Q(piece_identite_verso__isnull=True),
    )
    return [compte for compte in inactifs if argent_en_jeu(compte) is None]


def purger(avant):
    """Efface les données personnelles des dossiers et déclarations terminés avant `avant`."""
    compteur = {'dossiers': 0, 'pertes': 0, 'decouvertes': 0, 'depots': 0, 'comptes': 0}

    termines = Transaction.objects.filter(
        Q(statut__in=('libere', 'rembourse')) | Q(active=False), updated_at__lt=avant,
    )
    pertes = DeclarationPerte.objects.filter(
        Q(pk__in=termines.values('declaration_perte')) | Q(statut='cloture', updated_at__lt=avant)
        | Q(active=False, updated_at__lt=avant)
    ).exclude(pk__in=_encore_actives(DeclarationPerte, 'declaration_perte').values('pk'))
    decouvertes = DeclarationDecouverte.objects.filter(
        Q(pk__in=termines.values('declaration_decouverte')) | Q(statut='cloture', updated_at__lt=avant)
        | Q(active=False, updated_at__lt=avant)
    ).exclude(pk__in=_encore_actives(DeclarationDecouverte, 'declaration_decouverte').values('pk'))
    depots = Depot.objects.filter(dossier__in=termines).exclude(statut='en_garde')

    compteur['dossiers'] = termines.count()
    for perte in pertes:
        compteur['pertes'] += effacer_perte(perte)
    for decouverte in decouvertes:
        compteur['decouvertes'] += effacer_decouverte(decouverte)
    for depot in depots:
        if not (depot.numero_piece_deposant or depot.numero_piece_proprietaire or depot.photo_depot):
            continue
        _effacer_photo(depot.photo_depot)
        depot.numero_piece_deposant = ''
        depot.numero_piece_proprietaire = ''
        depot.photo_depot = None
        depot.save(update_fields=['numero_piece_deposant', 'numero_piece_proprietaire', 'photo_depot'])
        compteur['depots'] += 1
    for compte in comptes_sans_activite(avant):
        compteur['comptes'] += effacer_identite_compte(compte)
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
            f"{compteur['depots']} dépôt(s) ({compteur['dossiers']} dossier(s) terminé(s)), "
            f"pièce d'identité de {compteur['comptes']} compte(s) inactif(s)."
        )
