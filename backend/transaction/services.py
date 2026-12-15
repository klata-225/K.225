"""
Règles métier du dossier de restitution, du séquestre et des frais d'annonce.

Toutes les opérations verrouillent les lignes concernées (select_for_update)
à l'intérieur d'une transaction de base de données.
"""
import logging
from decimal import Decimal
from datetime import datetime, time, timedelta

from django.conf import settings
from django.db import transaction as db_transaction
from django.db.models import Q
from django.utils import timezone

from base.utils import generer_code_numerique
from document.matching import pays_compatibles, score as score_correspondance
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from notification.services import notifier
from transaction.models.lot import Lot
from transaction.models.paiement_declaration import PaiementDeclaration
from transaction.models.reference_paiement import ReferencePaiement
from transaction.models.transaction import Transaction

logger = logging.getLogger('klata.paiement')

# Un paiement est « en cours » si son lien a moins d'une heure : on ne remet pas
# la pièce à disposition pendant ce temps.
DUREE_PAIEMENT_EN_COURS = timedelta(hours=1)


class ErreurMetier(Exception):
    """Opération refusée pour une raison métier (renvoyée en 400)."""


# --- Déclarations réservées par un dossier -------------------------------------------

def dossiers_actifs_sur(**filtre):
    """Dossiers qui bloquent une déclaration : demande en cours ou accès accordé."""
    return Transaction.objects.filter(active=True, statut_acces__in=('demande', 'accorde'), **filtre).exclude(
        statut__in=('libere', 'rembourse')
    )


def _liberer_perte(perte_id, sauf_dossier=None):
    """La perte repart en recherche, sauf si un autre dossier actif l'utilise."""
    if perte_id is None:
        return
    autres = dossiers_actifs_sur(declaration_perte_id=perte_id)
    if sauf_dossier is not None:
        autres = autres.exclude(pk=sauf_dossier)
    if not autres.exists():
        if DeclarationPerte.objects.filter(pk=perte_id, active=True).update(statut='en_recherche'):
            # .update() ne déclenche pas le signal : la perte est rapprochée des pièces publiées entre-temps
            from document.signals import lancer_rapprochement_perte
            db_transaction.on_commit(lambda: lancer_rapprochement_perte(perte_id))


def _remettre_a_disposition(dossier, motif):
    """
    Le dossier s'arrête avant paiement (désistement, délai dépassé) :
    la pièce redevient réclamable et la perte repart en recherche. Un pack
    dont il faisait partie est défait (tarif unitaire pour les autres pièces).
    """
    from transaction.pack import dissoudre_lot, lot_en_attente
    lot = lot_en_attente(dossier)
    if lot is not None:
        dissoudre_lot(lot)
        dossier.refresh_from_db()
    dossier.active = False
    dossier.save(update_fields=['active', 'updated_at'])
    if dossier.statut_acces == 'accorde' and dossier.declaration_decouverte_id:
        decouverte_id = dossier.declaration_decouverte_id
        if DeclarationDecouverte.objects.filter(pk=decouverte_id, statut='matche').update(statut='en_attente'):
            # La pièce est de nouveau réclamable : les pertes déclarées entre-temps sont prévenues
            from document.signals import lancer_rapprochement_decouverte
            db_transaction.on_commit(lambda: lancer_rapprochement_decouverte(decouverte_id))
    _liberer_perte(dossier.declaration_perte_id, sauf_dossier=dossier.pk)
    logger.info("Dossier %s arrêté avant paiement : %s", dossier.pk, motif)


def lot_paiement_en_cours(lot):
    return ReferencePaiement.objects.filter(
        lot=lot, statut='en_attente', created_at__gte=timezone.now() - DUREE_PAIEMENT_EN_COURS
    ).exists()


def _paiement_en_cours(dossier):
    """Un lien de paiement récent existe pour ce dossier ou pour son pack."""
    seuil = timezone.now() - DUREE_PAIEMENT_EN_COURS
    references = ReferencePaiement.objects.filter(statut='en_attente', created_at__gte=seuil)
    if dossier.lot_id:
        return references.filter(Q(dossier=dossier) | Q(lot_id=dossier.lot_id)).exists()
    return references.filter(dossier=dossier).exists()


# --- Demande d'accès -------------------------------------------------------------

MESSAGE_SANS_CORRESPONDANCE = (
    "Les informations de votre déclaration ne correspondent pas à cette pièce. Vérifiez le nom complet, "
    "la date de naissance et le numéro indiqués dans votre déclaration de perte."
)


def reclamer(demandeur, decouverte, perte=None, infos=None):
    """
    « C'est ma pièce » : ouvre un dossier en attente de l'accord de la personne
    qui a trouvé la pièce. Les informations du demandeur viennent de sa
    déclaration de perte ; à défaut, `infos` sert à en créer une.
    """
    with db_transaction.atomic():
        decouverte = DeclarationDecouverte.objects.select_for_update().get(pk=decouverte.pk)
        if not decouverte.active or decouverte.statut != 'en_attente':
            raise ErreurMetier("Cette pièce n'est plus disponible.")
        if settings.FRAIS_DECLARATION_OBLIGATOIRES and not decouverte.frais_payes:
            raise ErreurMetier("Cette pièce n'est plus disponible.")
        if decouverte.inventeur_id == demandeur.pk:
            raise ErreurMetier("Vous ne pouvez pas réclamer une pièce que vous avez trouvée.")
        # Une seule demande par pièce et par personne, même annulée ou refusée
        if Transaction.objects.filter(perdant=demandeur, declaration_decouverte=decouverte).exists():
            raise ErreurMetier("Vous avez déjà réclamé cette pièce.")
        mes_demandes = Transaction.objects.filter(perdant=demandeur)
        if mes_demandes.filter(statut_acces='demande', active=True).count() >= settings.RECLAMATIONS_EN_ATTENTE_MAX:
            raise ErreurMetier("Trop de demandes en attente. Patientez les réponses avant d'en envoyer d'autres.")
        if mes_demandes.filter(created_at__gte=timezone.now() - timedelta(hours=24)).count() >= settings.RECLAMATIONS_PAR_JOUR_MAX:
            raise ErreurMetier("Vous avez fait trop de demandes aujourd'hui. Réessayez demain.")

        if perte is not None:
            perte = DeclarationPerte.objects.select_for_update().get(pk=perte.pk)
            if (perte.perdant_id != demandeur.pk or not perte.active
                    or perte.statut != 'en_recherche' or perte.type_document_id != decouverte.type_document_id):
                raise ErreurMetier("Cette déclaration de perte ne peut pas être utilisée pour cette pièce.")
            if dossiers_actifs_sur(declaration_perte=perte).exists():
                raise ErreurMetier("Cette déclaration de perte est déjà utilisée dans une autre demande.")
            if not pays_compatibles(perte.pays_delivrance_id, decouverte.pays_delivrance_id):
                raise ErreurMetier("Cette pièce a été délivrée par un autre pays que celle que vous avez perdue.")
        elif infos:
            perte = DeclarationPerte.objects.create(
                perdant=demandeur,
                telephone_contact=demandeur.telephone,
                numero_verifie=True,
                type_document=decouverte.type_document,
                **infos,
            )
        else:
            raise ErreurMetier("Décrivez votre perte pour que la personne puisse vérifier que la pièce est à vous.")

        # Même règle que les alertes : seule une déclaration qui correspond à la pièce
        # permet de la réclamer (sans dire quel élément diffère)
        score = score_correspondance(perte, decouverte)
        if score == 0:
            raise ErreurMetier(MESSAGE_SANS_CORRESPONDANCE)

        type_doc = decouverte.type_document
        dossier = Transaction.objects.create(
            perdant=demandeur,
            inventeur=decouverte.inventeur,
            declaration_perte=perte,
            declaration_decouverte=decouverte,
            montant_recompense=type_doc.montant_recompense,
            commission_klata=type_doc.commission_klata,
            part_police=type_doc.part_police,
            montant_inventeur=type_doc.montant_inventeur,
            score_correspondance=score,
            statut_acces='demande',
        )
        # Texte fixe : aucun contenu saisi par le demandeur ne part par SMS.
        notifier(decouverte.inventeur, 'ACCES', "Demande d'accès",
                 f"Une personne pense que la pièce ({type_doc}) que vous avez trouvée est la sienne. "
                 f"Comparez ses informations dans votre espace KLATA.")
    return dossier


def repondre_acces(dossier_id, inventeur, accorder):
    """
    L'inventeur accorde ou refuse l'accès. Accorder réserve la pièce et la
    perte : les autres demandes sur cette même pièce sont refusées.
    """
    with db_transaction.atomic():
        dossier = Transaction.objects.select_for_update().get(pk=dossier_id)
        if dossier.inventeur_id != inventeur.pk:
            raise ErreurMetier("Seule la personne qui a trouvé la pièce peut répondre.")
        if dossier.statut_acces != 'demande' or not dossier.active:
            raise ErreurMetier("Cette demande a déjà reçu une réponse.")

        maintenant = timezone.now()
        if not accorder:
            dossier.statut_acces = 'refuse'
            dossier.date_reponse_acces = maintenant
            dossier.save(update_fields=['statut_acces', 'date_reponse_acces', 'updated_at'])
            notifier(dossier.perdant, 'ACCES', "Demande refusée",
                     "La personne qui détient la pièce indique qu'elle ne vous appartient pas. "
                     "Votre déclaration de perte reste active.")
            return dossier

        perte = DeclarationPerte.objects.select_for_update().filter(pk=dossier.declaration_perte_id).first()
        if perte is None or not perte.active or perte.statut != 'en_recherche':
            raise ErreurMetier("La déclaration de perte de ce dossier n'est plus disponible.")
        reservee = DeclarationDecouverte.objects.filter(
            pk=dossier.declaration_decouverte_id, statut='en_attente', active=True
        ).update(statut='matche')
        if not reservee:
            raise ErreurMetier("Cette pièce a déjà été attribuée.")

        dossier.statut_acces = 'accorde'
        dossier.date_reponse_acces = maintenant
        dossier.date_limite_paiement = maintenant + timedelta(hours=settings.DELAI_PAIEMENT_HEURES)
        dossier.save(update_fields=['statut_acces', 'date_reponse_acces', 'date_limite_paiement', 'updated_at'])
        perte.statut = 'match_trouve'
        perte.save(update_fields=['statut', 'updated_at'])
        notifier(dossier.perdant, 'ACCES', "Accès accordé",
                 f"Vous pouvez voir la pièce et payer la récompense de {dossier.montant_recompense} FCFA "
                 f"avant le {timezone.localtime(dossier.date_limite_paiement):%d/%m/%Y à %H:%M}.")

        autres = Transaction.objects.select_for_update().filter(
            declaration_decouverte_id=dossier.declaration_decouverte_id, statut_acces='demande', active=True,
        ).exclude(pk=dossier.pk)
        for autre in autres:
            autre.statut_acces = 'refuse'
            autre.date_reponse_acces = maintenant
            autre.save(update_fields=['statut_acces', 'date_reponse_acces', 'updated_at'])
            notifier(autre.perdant, 'ACCES', "Demande refusée",
                     "Cette pièce a été attribuée à une autre personne. Votre déclaration de perte reste active.")
    return dossier


def annuler_demande(dossier_id, demandeur):
    """
    Le propriétaire se retire : demande sans réponse, ou accès accordé mais pas
    encore payé (la pièce redevient alors réclamable).
    """
    with db_transaction.atomic():
        dossier = Transaction.objects.select_for_update().get(pk=dossier_id)
        if dossier.perdant_id != demandeur.pk:
            raise ErreurMetier("Seule la personne qui a fait la demande peut l'annuler.")
        if not dossier.active or dossier.statut_acces not in ('demande', 'accorde') \
                or dossier.statut not in ('en_attente', 'echoue'):
            raise ErreurMetier("Ce dossier ne peut plus être annulé.")
        if _paiement_en_cours(dossier):
            raise ErreurMetier("Un paiement est en cours pour ce dossier : patientez sa confirmation.")
        a_prevenir = dossier.inventeur if dossier.statut_acces == 'accorde' else None
        _remettre_a_disposition(dossier, "désistement du propriétaire")
        if a_prevenir:
            notifier(a_prevenir, 'ACCES', "Demande retirée",
                     "Le demandeur s'est retiré : votre pièce est de nouveau disponible pour son propriétaire.")
    return dossier


# --- Paiements (récompense et frais d'annonce) ------------------------------------

def lien_paiement_existant(objet, moyen=''):
    """
    Lien récent encore en attente, à réutiliser plutôt que d'en créer un autre
    (double clic). Seulement pour le même opérateur : chaque lien Jèko mène à un opérateur.
    """
    seuil = timezone.now() - timedelta(minutes=settings.LIEN_PAIEMENT_VALIDITE_MINUTES)
    return objet.references_paiement.filter(statut='en_attente', moyen=moyen, created_at__gte=seuil).first()


def appliquer_pourboire(sequestre, pourboire):
    """
    Pourboire facultatif du propriétaire, avant paiement : ajouté à la récompense
    et versé en entier à la personne qui a trouvé la pièce (pas de commission).
    """
    pourboire = Decimal(pourboire or 0)
    if pourboire < 0 or pourboire > settings.POURBOIRE_MAX:
        raise ErreurMetier(f"Le pourboire va de 0 à {settings.POURBOIRE_MAX} FCFA.")
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre.pk)
        if sequestre.statut not in ('en_attente', 'echoue'):
            raise ErreurMetier("Cette transaction a déjà été payée.")
        if sequestre.lot_id and sequestre.lot.statut == 'en_attente':
            raise ErreurMetier("Le pourboire n'est pas disponible pour un pack.")
        ecart = pourboire - sequestre.pourboire
        if ecart:
            sequestre.montant_recompense += ecart
            sequestre.montant_inventeur += ecart
            sequestre.pourboire = pourboire
            sequestre.save(update_fields=['montant_recompense', 'montant_inventeur', 'pourboire', 'updated_at'])
    return sequestre


def preparer_paiement_sequestre(sequestre, reference, demande, moyen=''):
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre.pk)
        if sequestre.statut_acces != 'accorde' or not sequestre.active:
            raise ErreurMetier("La personne qui a trouvé la pièce doit d'abord vous ouvrir l'accès.")
        if sequestre.statut not in ('en_attente', 'echoue'):
            raise ErreurMetier("Cette transaction a déjà été payée.")
        if sequestre.lot_id and sequestre.lot.statut == 'en_attente':
            raise ErreurMetier("Cette pièce fait partie d'un pack : payez le pack.")
        ReferencePaiement.objects.create(
            reference=reference, dossier=sequestre, montant=sequestre.montant_recompense,
            lien_paiement=demande.lien, id_prestataire=demande.id_prestataire, moyen=moyen,
        )
        sequestre.statut = 'en_attente'
        sequestre.reference_genius = reference
        sequestre.lien_paiement = demande.lien
        sequestre.save(update_fields=['statut', 'reference_genius', 'lien_paiement', 'updated_at'])
    return sequestre


def preparer_paiement_lot(lot, reference, demande, moyen=''):
    with db_transaction.atomic():
        lot = Lot.objects.select_for_update().get(pk=lot.pk)
        if lot.statut != 'en_attente':
            raise ErreurMetier("Ce pack n'est plus payable.")
        ReferencePaiement.objects.create(
            reference=reference, lot=lot, montant=lot.montant_recompense,
            lien_paiement=demande.lien, id_prestataire=demande.id_prestataire, moyen=moyen,
        )
        lot.reference_genius = reference
        lot.lien_paiement = demande.lien
        lot.save(update_fields=['reference_genius', 'lien_paiement', 'updated_at'])
    return lot


def preparer_paiement_declaration(paiement, reference, demande, moyen=''):
    with db_transaction.atomic():
        paiement = PaiementDeclaration.objects.select_for_update().get(pk=paiement.pk)
        if paiement.statut == 'paye':
            raise ErreurMetier("Ce paiement a déjà été effectué.")
        ReferencePaiement.objects.create(
            reference=reference, paiement_declaration=paiement, montant=paiement.montant,
            lien_paiement=demande.lien, id_prestataire=demande.id_prestataire, moyen=moyen,
        )
        paiement.statut = 'en_attente'
        paiement.reference_genius = reference
        paiement.lien_paiement = demande.lien
        paiement.save(update_fields=['statut', 'reference_genius', 'lien_paiement', 'updated_at'])
    return paiement


def traiter_notification_paiement(reference, succes, montant):
    """
    Applique le résultat d'un paiement (webhook Jèko relu par l'API, ou simulation).
    - Toute référence créée pour l'objet est reconnue (pas seulement la dernière).
    - Idempotent : une référence déjà traitée ne change plus rien.
    - Un succès est pris en compte même après un échec ; un succès sur un objet
      déjà payé est marqué « doublon » pour remboursement.
    Renvoie (trouve, message).
    """
    with db_transaction.atomic():
        ref = ReferencePaiement.objects.select_for_update().filter(reference=reference).first()
        if ref is None:
            return False, 'Référence introuvable'
        # Un succès reste accepté après un échec sur la même référence (argent reçu)
        if ref.statut not in ('en_attente', 'echoue') or (ref.statut == 'echoue' and not succes):
            return True, 'Notification déjà traitée'
        if succes and montant != ref.montant:
            raise ErreurMetier("Le montant payé ne correspond pas au montant attendu.")
        ref.traitee_le = timezone.now()
        if ref.dossier_id:
            message = _traiter_paiement_sequestre(ref, succes)
        elif ref.lot_id:
            message = _traiter_paiement_lot(ref, succes)
        else:
            message = _traiter_paiement_declaration(ref, succes)
        ref.save(update_fields=['statut', 'traitee_le'])
    return True, message


def _marquer_doublon(ref, cible):
    ref.statut = 'doublon'
    logger.error("Paiement reçu en double (référence %s, %s) : à rembourser.", ref.reference, cible)
    return 'Paiement en double enregistré pour remboursement'


def _traiter_paiement_declaration(ref, succes):
    paiement = PaiementDeclaration.objects.select_for_update().get(pk=ref.paiement_declaration_id)
    if not succes:
        ref.statut = 'echoue'
        if paiement.statut == 'en_attente' and paiement.reference_genius == ref.reference:
            paiement.statut = 'echoue'
            paiement.save(update_fields=['statut', 'updated_at'])
        return 'Paiement déclaration échoué'

    declarations = list(paiement.declarations.all())
    if paiement.statut == 'paye' or (declarations and all(d.frais_payes for d in declarations)):
        return _marquer_doublon(ref, f"frais d'annonce {paiement.pk}")
    ref.statut = 'reussi'
    paiement.statut = 'paye'
    paiement.date_paiement = timezone.now()
    paiement.reference_genius = ref.reference
    paiement.save(update_fields=['statut', 'date_paiement', 'reference_genius', 'updated_at'])
    a_publier = [d.pk for d in declarations if not d.frais_payes]
    DeclarationDecouverte.objects.filter(pk__in=a_publier).update(frais_payes=True)
    # Les pièces publiées déclenchent les alertes de correspondance
    from document.signals import lancer_rapprochement_decouverte
    for pk in a_publier:
        db_transaction.on_commit(lambda pk=pk: lancer_rapprochement_decouverte(pk))
    return 'Paiement déclaration confirmé'


def _code_unique(prefixe, champ):
    """Code du type DEP-482913, unique parmi tous les dossiers."""
    while True:
        code = f"{prefixe}-{generer_code_numerique(6)}"
        if not Transaction.objects.filter(**{champ: code}).exists():
            return code


def est_jour_ouvre(jour):
    from localisation.models import JourFerie
    return jour.weekday() < 5 and not JourFerie.objects.filter(date=jour).exists()


def echeance_depot(depuis):
    """
    Date limite de dépôt : DELAI_DEPOT_HEURES heures ouvrées après le paiement,
    sans compter le week-end ni les jours fériés (postes fermés par défaut).
    Paiement le vendredi à 14 h -> échéance le mardi à 14 h. Un paiement fait
    un jour non ouvré fait démarrer le délai au jour ouvré suivant, à minuit.
    """
    echeance = timezone.localtime(depuis)
    restant = timedelta(hours=settings.DELAI_DEPOT_HEURES)
    while restant > timedelta(0):
        minuit_suivant = (echeance + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        if not est_jour_ouvre(echeance.date()):
            echeance = minuit_suivant
            continue
        pas = min(restant, minuit_suivant - echeance)
        echeance += pas
        restant -= pas
    return echeance


def _traiter_paiement_sequestre(ref, succes):
    sequestre = Transaction.objects.select_for_update().get(pk=ref.dossier_id)
    if not succes:
        ref.statut = 'echoue'
        if sequestre.statut == 'en_attente' and sequestre.reference_genius == ref.reference:
            sequestre.statut = 'echoue'
            sequestre.save(update_fields=['statut', 'updated_at'])
            notifier(sequestre.perdant, 'PAIEMENT', "Paiement échoué",
                     "Le paiement de la récompense a échoué. Vous pouvez réessayer depuis votre espace.")
        return 'Paiement séquestre échoué'

    if sequestre.statut not in ('en_attente', 'echoue') or not sequestre.active:
        return _marquer_doublon(ref, f"dossier {sequestre.pk} ({sequestre.statut})")

    ref.statut = 'reussi'
    _mettre_en_sequestre(sequestre, ref.reference)
    return 'Transaction séquestre confirmée'


def _traiter_paiement_lot(ref, succes):
    lot = Lot.objects.select_for_update().get(pk=ref.lot_id)
    if not succes:
        ref.statut = 'echoue'
        return 'Paiement pack échoué'
    dossiers = list(Transaction.objects.select_for_update().filter(lot=lot))
    if lot.statut != 'en_attente' or not dossiers or any(
        not d.active or d.statut not in ('en_attente', 'echoue') for d in dossiers
    ):
        return _marquer_doublon(ref, f"pack {lot.pk} ({lot.statut})")
    ref.statut = 'reussi'
    lot.statut = 'paye'
    lot.reference_genius = ref.reference
    lot.date_paiement = timezone.now()
    lot.save(update_fields=['statut', 'reference_genius', 'date_paiement', 'updated_at'])
    for dossier in dossiers:
        # La référence (unique) reste sur le pack, pas sur chacun de ses dossiers
        _mettre_en_sequestre(dossier, None)
    return 'Paiement pack confirmé'


def _mettre_en_sequestre(sequestre, reference):
    """Paiement reçu : codes DEP/RET, échéance de dépôt et notifications."""
    maintenant = timezone.now()
    sequestre.statut = 'en_sequestre'
    sequestre.reference_genius = reference
    sequestre.date_paiement = maintenant
    sequestre.date_limite_depot = echeance_depot(maintenant)
    sequestre.code_depot = _code_unique('DEP', 'code_depot')
    sequestre.code_retrait = _code_unique('RET', 'code_retrait')
    sequestre.save(update_fields=[
        'statut', 'reference_genius', 'date_paiement', 'date_limite_depot', 'code_depot', 'code_retrait',
        'updated_at',
    ])
    if sequestre.declaration_perte_id:
        DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='en_verification')

    limite = f"{timezone.localtime(sequestre.date_limite_depot):%d/%m/%Y à %H:%M}"
    notifier(sequestre.perdant, 'SEQUESTRE', "Récompense en séquestre",
             f"Votre paiement est sécurisé. La personne qui a trouvé votre pièce doit la déposer dans un "
             f"commissariat avant le {limite} ; vous serez prévenu avec votre code de retrait.")
    notifier(sequestre.inventeur, 'SEQUESTRE', "Récompense en séquestre",
             f"Le propriétaire a payé la récompense. Déposez la pièce dans un commissariat avant le {limite} "
             f"avec votre code de dépôt {sequestre.code_depot}.")


# --- Rendez-vous de dépôt au commissariat ------------------------------------------

CRENEAUX = ['08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00']
CRENEAUX_WEEKEND = ['08:00', '09:00', '10:00', '11:00']


def planifier_depot(dossier_id, inventeur, commissariat, jour, heure):
    """
    La personne qui a trouvé la pièce choisit le poste, le jour et l'heure du
    dépôt, avant la date limite. Le rendez-vous peut être modifié tant que la
    pièce n'est pas déposée.
    """
    with db_transaction.atomic():
        dossier = Transaction.objects.select_for_update().get(pk=dossier_id)
        if dossier.inventeur_id != inventeur.pk:
            raise ErreurMetier("Seule la personne qui a trouvé la pièce planifie le dépôt.")
        if dossier.statut != 'en_sequestre':
            raise ErreurMetier("Le dépôt se planifie une fois la récompense payée.")
        if dossier.depot_actuel is not None:
            raise ErreurMetier("La pièce a déjà été déposée.")
        if not commissariat.active or not commissariat.ouvert:
            raise ErreurMetier("Ce commissariat n'accepte pas de dépôt pour le moment.")
        if not commissariat.ville.service_disponible:
            raise ErreurMetier("KLATA n'est pas encore disponible dans cette ville.")

        week_end = jour.weekday() >= 5
        if week_end and not commissariat.ouvert_weekend:
            raise ErreurMetier("Ce commissariat est fermé le week-end.")
        if not week_end and not est_jour_ouvre(jour):
            raise ErreurMetier("Ce jour est férié : choisissez un autre jour.")
        if heure not in (CRENEAUX_WEEKEND if week_end else CRENEAUX):
            raise ErreurMetier("Ce créneau n'est pas proposé.")

        heures, minutes = (int(v) for v in heure.split(':'))
        rdv = timezone.make_aware(datetime.combine(jour, time(heures, minutes)))
        if rdv <= timezone.now():
            raise ErreurMetier("Choisissez un créneau à venir.")
        if dossier.date_limite_depot and rdv > dossier.date_limite_depot:
            raise ErreurMetier("Le rendez-vous doit avoir lieu avant la date limite de dépôt.")

        dossier.rdv_commissariat = commissariat
        dossier.rdv_date = rdv
        dossier.save(update_fields=['rdv_commissariat', 'rdv_date', 'updated_at'])
        notifier(dossier.perdant, 'RDV', "Rendez-vous de dépôt fixé",
                 f"Votre pièce sera déposée au {commissariat.libelle} le "
                 f"{timezone.localtime(rdv):%d/%m/%Y à %H:%M}.")
    return dossier


# --- Délais (commande verifier_delais_depot) -----------------------------------------

def traiter_delais_depot(maintenant=None):
    """
    À lancer régulièrement :
    - dossier accordé mais pas payé dans le délai : la pièce est remise à disposition ;
    - rappel à la personne qui a trouvé la pièce avant l'échéance de dépôt ;
    - remboursement du propriétaire si la pièce n'est pas déposée à temps ;
    - rappel au propriétaire dont la pièce attend au commissariat.
    Renvoie (nombre de rappels de dépôt, nombre de remboursements).
    """
    maintenant = maintenant or timezone.now()

    for dossier in Transaction.objects.filter(
        active=True, statut_acces='accorde', statut__in=('en_attente', 'echoue'),
        date_limite_paiement__lte=maintenant,
    ):
        with db_transaction.atomic():
            dossier = Transaction.objects.select_for_update().get(pk=dossier.pk)
            if not dossier.active or dossier.statut not in ('en_attente', 'echoue') or _paiement_en_cours(dossier):
                continue
            _remettre_a_disposition(dossier, "délai de paiement dépassé")
            notifier(dossier.perdant, 'PAIEMENT', "Dossier expiré",
                     "La récompense n'a pas été payée dans le délai : la pièce est de nouveau disponible.")
            notifier(dossier.inventeur, 'ACCES', "Dossier expiré",
                     "Le propriétaire n'a pas payé dans le délai : votre pièce est de nouveau disponible.")

    en_attente_de_depot = Transaction.objects.filter(
        statut='en_sequestre', active=True, depot__isnull=True, date_limite_depot__isnull=False,
    )

    rappels = 0
    seuil_rappel = maintenant + timedelta(hours=settings.RAPPEL_DEPOT_HEURES)
    for dossier in en_attente_de_depot.filter(
        rappel_depot_envoye=False, date_limite_depot__gt=maintenant, date_limite_depot__lte=seuil_rappel,
    ):
        # Mise à jour conditionnelle : deux exécutions simultanées n'envoient qu'un rappel
        if not Transaction.objects.filter(pk=dossier.pk, rappel_depot_envoye=False).update(rappel_depot_envoye=True):
            continue
        notifier(dossier.inventeur, 'RDV', "Rappel : dépôt de la pièce",
                 f"Déposez la pièce avant le {timezone.localtime(dossier.date_limite_depot):%d/%m/%Y à %H:%M} "
                 f"avec votre code {dossier.code_depot}, sinon le propriétaire sera remboursé.")
        rappels += 1

    remboursements = 0
    for dossier in en_attente_de_depot.filter(date_limite_depot__lte=maintenant):
        try:
            rembourser(dossier.pk, motif="la pièce n'a pas été déposée dans le délai")
        except ErreurMetier:
            continue
        notifier(dossier.inventeur, 'PAIEMENT', "Dossier annulé",
                 "La pièce n'a pas été déposée dans le délai : le dossier est annulé et le propriétaire remboursé.")
        remboursements += 1

    from commissariat.models import Depot
    for depot in Depot.objects.filter(
        statut='en_garde', rappel_retrait_envoye=False,
        date_depot__lte=maintenant - timedelta(days=settings.RAPPEL_RETRAIT_JOURS),
    ).select_related('dossier__perdant', 'commissariat'):
        if not Depot.objects.filter(pk=depot.pk, rappel_retrait_envoye=False).update(rappel_retrait_envoye=True):
            continue
        notifier(depot.dossier.perdant, 'RDV', "Votre pièce vous attend",
                 f"Votre pièce vous attend au {depot.commissariat.libelle}. Présentez-vous avec une pièce "
                 f"d'identité et votre code de retrait.")
        logger.warning("Pièce en garde depuis plus de %s jours : dépôt %s.", settings.RAPPEL_RETRAIT_JOURS, depot.pk)
    return rappels, remboursements


def traiter_reponses_acces(maintenant=None):
    """
    Demandes d'accès sans réponse de la personne qui a trouvé la pièce :
    relance après RELANCE_ACCES_HEURES, puis la demande est libérée après
    DELAI_REPONSE_ACCES_HEURES (la perte du demandeur repart en recherche).
    Renvoie (relances, demandes libérées).
    """
    maintenant = maintenant or timezone.now()
    en_attente = Transaction.objects.filter(active=True, statut_acces='demande')

    relances = 0
    for dossier in en_attente.filter(
        relance_acces_envoyee=False,
        created_at__lte=maintenant - timedelta(hours=settings.RELANCE_ACCES_HEURES),
        created_at__gt=maintenant - timedelta(hours=settings.DELAI_REPONSE_ACCES_HEURES),
    ):
        if not Transaction.objects.filter(pk=dossier.pk, relance_acces_envoyee=False).update(relance_acces_envoyee=True):
            continue
        notifier(dossier.inventeur, 'ACCES', "Rappel : une personne attend votre réponse",
                 "Quelqu'un pense que la pièce que vous avez trouvée est la sienne. Comparez ses informations "
                 "dans votre espace KLATA : sans réponse, la demande sera annulée.")
        relances += 1

    liberees = 0
    for dossier in en_attente.filter(created_at__lte=maintenant - timedelta(hours=settings.DELAI_REPONSE_ACCES_HEURES)):
        with db_transaction.atomic():
            dossier = Transaction.objects.select_for_update().get(pk=dossier.pk)
            if not dossier.active or dossier.statut_acces != 'demande':
                continue
            _remettre_a_disposition(dossier, "sans réponse de la personne qui a trouvé la pièce")
            notifier(dossier.perdant, 'ACCES', "Demande sans réponse",
                     "La personne qui détient la pièce n'a pas répondu à temps. Votre déclaration de perte "
                     "reste active et vous pouvez refaire une demande.")
        liberees += 1
    return relances, liberees


def relancer_frais_impayes(maintenant=None):
    """
    Pièce déclarée mais frais d'annonce jamais payés : elle n'est pas publiée,
    donc personne n'est prévenu. Une seule relance, après RELANCE_FRAIS_HEURES.
    Renvoie le nombre de relances envoyées.
    """
    if not settings.FRAIS_DECLARATION_OBLIGATOIRES:
        return 0
    from document.matching import pertes_correspondantes
    maintenant = maintenant or timezone.now()
    relances = 0
    for decouverte in DeclarationDecouverte.objects.filter(
        active=True, statut='en_attente', frais_payes=False, relance_frais_envoyee=False,
        created_at__lte=maintenant - timedelta(hours=settings.RELANCE_FRAIS_HEURES),
    ).select_related('inventeur', 'type_document'):
        if not DeclarationDecouverte.objects.filter(pk=decouverte.pk, relance_frais_envoyee=False).update(
            relance_frais_envoyee=True,
        ):
            continue
        if pertes_correspondantes(decouverte):
            message = (f"Quelqu'un a déclaré la perte d'une pièce qui correspond à la {decouverte.type_document} "
                       f"que vous avez trouvée. Activez votre annonce (100 FCFA) pour qu'il puisse la récupérer.")
        else:
            message = (f"Votre annonce pour la {decouverte.type_document} trouvée n'est pas encore active. "
                       f"Activez-la (100 FCFA) pour que son propriétaire puisse la retrouver.")
        notifier(decouverte.inventeur, 'PAIEMENT', "Activez votre annonce", message)
        relances += 1
    return relances


def traiter_pieces_oubliees(maintenant=None):
    """
    Annonces jamais réclamées depuis DECOUVERTE_DUREE_MAX_JOURS : closes, et la
    personne est invitée à remettre la pièce à un commissariat ou à l'administration.

    Une pièce déposée mais jamais retirée n'est pas traitée ici : elle reste en
    garde et la récompense reste bloquée. Rien n'est versé à l'inventeur sans
    restitution au propriétaire ; l'équipe suit ces pièces dans la supervision.
    Renvoie le nombre d'annonces closes.
    """
    maintenant = maintenant or timezone.now()

    closes = 0
    anciennes = DeclarationDecouverte.objects.filter(
        active=True, statut='en_attente',
        created_at__lte=maintenant - timedelta(days=settings.DECOUVERTE_DUREE_MAX_JOURS),
    )
    for decouverte in anciennes:
        if dossiers_actifs_sur(declaration_decouverte=decouverte).exists():
            continue
        if not DeclarationDecouverte.objects.filter(pk=decouverte.pk, statut='en_attente').update(
            statut='cloture', expiree_le=maintenant,
        ):
            continue
        notifier(decouverte.inventeur, 'MATCH', "Pièce jamais réclamée",
                 f"Personne n'a réclamé la pièce ({decouverte.type_document}) que vous avez signalée. "
                 f"Merci de la remettre au commissariat le plus proche : elle sera transmise à l'administration.")
        closes += 1

    return closes


STATUTS_PERTE_SANS_SUITE = ('en_recherche', 'match_trouve')


def traiter_pertes_sans_suite(maintenant=None):
    """
    Déclarations de perte restées sans suite (aucun dossier en cours) depuis
    PERTE_DUREE_MAX_JOURS : le déclarant est prévenu PERTE_AVERTISSEMENT_JOURS
    avant, puis la déclaration est close et ses données personnelles effacées
    (loi n° 2013-450 : pas de conservation sans utilité). Le déclarant qui
    cherche encore sa pièce la déclare à nouveau.
    Renvoie (avertissements envoyés, déclarations closes).
    """
    from base.management.commands.purger_donnees import effacer_perte
    from notification.services import alerter_contact

    maintenant = maintenant or timezone.now()
    preavis = timedelta(days=settings.PERTE_AVERTISSEMENT_JOURS)
    en_cours = dossiers_actifs_sur(declaration_perte__isnull=False).values('declaration_perte')
    sans_suite = DeclarationPerte.objects.filter(
        active=True, statut__in=STATUTS_PERTE_SANS_SUITE,
    ).exclude(pk__in=en_cours)

    avertissements = 0
    a_avertir = sans_suite.filter(
        avertie_cloture_le__isnull=True,
        created_at__lte=maintenant - timedelta(days=settings.PERTE_DUREE_MAX_JOURS) + preavis,
    ).select_related('perdant', 'type_document')
    for perte in a_avertir:
        if not DeclarationPerte.objects.filter(pk=perte.pk, avertie_cloture_le__isnull=True).update(
            avertie_cloture_le=maintenant,
        ):
            continue
        titre = "Votre déclaration de perte va être close"
        message = (
            f"Votre déclaration de perte ({perte.type_document}, suivi {perte.reference_suivi}) est restée sans suite. "
            f"Elle sera close le {timezone.localdate(maintenant + preavis):%d/%m/%Y} et ses informations effacées. "
            f"Si vous cherchez toujours votre pièce, déclarez-la à nouveau sur KLATA."
        )
        if perte.perdant_id:
            notifier(perte.perdant, 'MATCH', titre, message)
        elif perte.telephone_contact:
            alerter_contact(perte.telephone_contact, titre, message)
        avertissements += 1

    closes = 0
    for perte_id in sans_suite.filter(avertie_cloture_le__lte=maintenant - preavis).values_list('pk', flat=True):
        with db_transaction.atomic():
            # Même filtre au moment de clore : une réclamation arrivée entre-temps garde la déclaration
            if not sans_suite.filter(pk=perte_id).update(statut='cloture'):
                continue
            effacer_perte(DeclarationPerte.objects.get(pk=perte_id))
        closes += 1
    return avertissements, closes


# --- Libération et remboursement ---------------------------------------------------

def liberer(sequestre_id):
    """
    Verse la récompense à la personne qui a trouvé la pièce. Appelée
    automatiquement quand le commissariat confirme la restitution.
    """
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre_id)
        if sequestre.statut != 'en_sequestre':
            raise ErreurMetier("Le séquestre n'est pas payé.")
        depot = sequestre.depot_actuel
        if depot is None or depot.statut != 'restituee':
            raise ErreurMetier("La pièce doit d'abord être restituée au commissariat.")
        sequestre.statut = 'libere'
        sequestre.date_liberation = timezone.now()
        sequestre.save(update_fields=['statut', 'date_liberation', 'updated_at'])
        _cloturer_declarations(sequestre)
        notifier(sequestre.inventeur, 'LIBERATION', "Récompense libérée",
                 f"Le propriétaire a récupéré sa pièce. Votre récompense de {sequestre.montant_inventeur} FCFA "
                 f"est disponible.")
    return sequestre


def rembourser(sequestre_id, motif=None, forcer=False):
    """
    Rembourse le perdant tant que la pièce n'a pas été déposée au commissariat
    (délai dépassé, litige). Une fois la pièce déposée, elle doit être rendue :
    le remboursement est refusé, sauf décision de l'administration (`forcer`,
    par exemple pour un dépôt frauduleux), qui place le dépôt en litige.
    """
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre_id)
        if sequestre.statut != 'en_sequestre':
            raise ErreurMetier("Seule une récompense en séquestre peut être remboursée.")
        depot = sequestre.depot_actuel
        if depot is not None and depot.statut == 'restituee':
            raise ErreurMetier("La pièce a déjà été restituée : la récompense ne peut plus être remboursée.")
        if depot is not None and not forcer:
            raise ErreurMetier("La pièce est déposée au commissariat : elle doit être restituée, pas remboursée.")
        if depot is not None:
            depot.statut = 'litige'
            depot.save(update_fields=['statut', 'updated_at'])
            logger.warning("Remboursement forcé du dossier %s : dépôt %s placé en litige.", sequestre.pk, depot.pk)
        sequestre.statut = 'rembourse'
        sequestre.save(update_fields=['statut', 'updated_at'])
        _liberer_perte(sequestre.declaration_perte_id, sauf_dossier=sequestre.pk)
        if sequestre.declaration_decouverte_id:
            DeclarationDecouverte.objects.filter(pk=sequestre.declaration_decouverte_id).update(statut='cloture')
        raison = f" : {motif}" if motif else ""
        notifier(sequestre.perdant, 'PAIEMENT', "Remboursement",
                 f"Votre paiement de {sequestre.montant_recompense} FCFA vous a été remboursé{raison}.")
    return sequestre


def _cloturer_declarations(sequestre):
    if sequestre.declaration_perte_id:
        DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='cloture')
    if sequestre.declaration_decouverte_id:
        DeclarationDecouverte.objects.filter(pk=sequestre.declaration_decouverte_id).update(statut='cloture')
