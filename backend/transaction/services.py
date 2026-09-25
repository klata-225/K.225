"""
Règles métier du séquestre et des frais d'annonce.

Toutes les opérations verrouillent la ligne concernée (select_for_update)
à l'intérieur d'une transaction de base de données.
"""
from datetime import datetime, time, timedelta

from django.conf import settings
from django.db import transaction as db_transaction
from django.utils import timezone

from base.utils import generer_code_numerique
from document.matching import calculer_score
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from notification.services import notifier
from transaction.models.paiement_declaration import PaiementDeclaration
from transaction.models.transaction import Transaction

class ErreurMetier(Exception):
    """Opération refusée pour une raison métier (renvoyée en 400)."""


# --- Demande d'accès -------------------------------------------------------------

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
        if decouverte.inventeur_id == demandeur.pk:
            raise ErreurMetier("Vous ne pouvez pas réclamer une pièce que vous avez trouvée.")
        if Transaction.objects.filter(
            perdant=demandeur, declaration_decouverte=decouverte, active=True,
            statut_acces__in=('demande', 'accorde'),
        ).exists():
            raise ErreurMetier("Vous avez déjà réclamé cette pièce.")
        en_attente = Transaction.objects.filter(perdant=demandeur, statut_acces='demande', active=True).count()
        if en_attente >= settings.RECLAMATIONS_EN_ATTENTE_MAX:
            raise ErreurMetier("Trop de demandes en attente. Patientez les réponses avant d'en envoyer d'autres.")

        if perte is not None:
            if (perte.perdant_id != demandeur.pk or not perte.active
                    or perte.statut != 'en_recherche' or perte.type_document_id != decouverte.type_document_id):
                raise ErreurMetier("Cette déclaration de perte ne peut pas être utilisée pour cette pièce.")
        elif infos:
            perte = DeclarationPerte.objects.create(
                perdant=demandeur,
                telephone_contact=demandeur.telephone,
                type_document=decouverte.type_document,
                **infos,
            )
        else:
            raise ErreurMetier("Décrivez votre perte pour que la personne puisse vérifier que la pièce est à vous.")

        type_doc = decouverte.type_document
        dossier = Transaction.objects.create(
            perdant=demandeur,
            inventeur=decouverte.inventeur,
            declaration_perte=perte,
            declaration_decouverte=decouverte,
            montant_recompense=type_doc.montant_recompense,
            commission_klata=type_doc.commission_klata,
            montant_inventeur=type_doc.montant_inventeur,
            score_correspondance=calculer_score(
                perte.numero_normalise, perte.nom_normalise,
                decouverte.numero_normalise, decouverte.nom_normalise,
            ),
            statut_acces='demande',
        )
        notifier(decouverte.inventeur, 'ACCES', "Quelqu'un réclame votre pièce",
                 f"{perte.nom_proprietaire} pense que la pièce ({type_doc}) que vous avez trouvée est la sienne. "
                 f"Comparez ses informations et ouvrez-lui l'accès si elles correspondent.")
    return dossier


def repondre_acces(dossier_id, inventeur, accorder):
    """
    L'inventeur accorde ou refuse l'accès. Accorder réserve la pièce :
    les autres demandes sur cette même pièce sont refusées.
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

        reservee = DeclarationDecouverte.objects.filter(
            pk=dossier.declaration_decouverte_id, statut='en_attente', active=True
        ).update(statut='matche')
        if not reservee:
            raise ErreurMetier("Cette pièce a déjà été attribuée.")

        dossier.statut_acces = 'accorde'
        dossier.date_reponse_acces = maintenant
        dossier.save(update_fields=['statut_acces', 'date_reponse_acces', 'updated_at'])
        if dossier.declaration_perte_id:
            DeclarationPerte.objects.filter(pk=dossier.declaration_perte_id).update(statut='match_trouve')
        notifier(dossier.perdant, 'ACCES', "Accès accordé",
                 f"Vous pouvez voir la pièce et payer la récompense de {dossier.montant_recompense} FCFA "
                 f"pour organiser sa restitution.")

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
    with db_transaction.atomic():
        dossier = Transaction.objects.select_for_update().get(pk=dossier_id)
        if dossier.perdant_id != demandeur.pk:
            raise ErreurMetier("Seule la personne qui a fait la demande peut l'annuler.")
        if dossier.statut_acces != 'demande' or not dossier.active:
            raise ErreurMetier("Seule une demande en attente de réponse peut être annulée.")
        dossier.active = False
        dossier.save(update_fields=['active', 'updated_at'])
    return dossier


# --- Webhook -----------------------------------------------------------------

def traiter_notification_paiement(reference, succes, montant):
    """
    Applique une notification de paiement. Idempotent : une notification
    déjà traitée (ou arrivée en retard) ne modifie plus rien.
    Renvoie (trouve, message).
    """
    with db_transaction.atomic():
        paiement = PaiementDeclaration.objects.select_for_update().filter(reference_genius=reference).first()
        if paiement is not None:
            return True, _traiter_paiement_declaration(paiement, succes, montant)

        sequestre = Transaction.objects.select_for_update().filter(reference_genius=reference).first()
        if sequestre is not None:
            return True, _traiter_paiement_sequestre(sequestre, succes, montant)

    return False, 'Référence introuvable'


def _traiter_paiement_declaration(paiement, succes, montant):
    if paiement.statut != 'en_attente':
        return 'Notification déjà traitée'
    if succes:
        if montant != paiement.montant:
            raise ErreurMetier("Le montant payé ne correspond pas au montant attendu.")
        paiement.statut = 'paye'
        paiement.date_paiement = timezone.now()
        paiement.save(update_fields=['statut', 'date_paiement', 'updated_at'])
        paiement.declarations.update(frais_payes=True)
        return 'Paiement déclaration confirmé'
    paiement.statut = 'echoue'
    paiement.save(update_fields=['statut', 'updated_at'])
    return 'Paiement déclaration échoué'


def _code_unique(prefixe, champ):
    """Code du type DEP-482913, unique parmi tous les dossiers."""
    while True:
        code = f"{prefixe}-{generer_code_numerique(6)}"
        if not Transaction.objects.filter(**{champ: code}).exists():
            return code


def echeance_depot(depuis):
    """
    Date limite de dépôt : DELAI_DEPOT_HEURES heures ouvrées après le paiement,
    sans compter le samedi ni le dimanche (les postes sont fermés le week-end
    par défaut). Paiement le vendredi à 14 h -> échéance le mardi à 14 h.
    """
    echeance = timezone.localtime(depuis)
    restant = timedelta(hours=settings.DELAI_DEPOT_HEURES)
    while restant > timedelta(0):
        if echeance.weekday() >= 5:
            # Reprise le lundi à la même heure que le paiement si l'on démarre un week-end
            jours = 7 - echeance.weekday()
            echeance = (echeance + timedelta(days=jours)).replace(hour=0, minute=0, second=0, microsecond=0)
            continue
        fin_du_jour = (echeance + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        pas = min(restant, fin_du_jour - echeance)
        echeance += pas
        restant -= pas
    return echeance


def _traiter_paiement_sequestre(sequestre, succes, montant):
    if sequestre.statut != 'en_attente':
        return 'Notification déjà traitée'
    if not succes:
        sequestre.statut = 'echoue'
        sequestre.save(update_fields=['statut', 'updated_at'])
        notifier(sequestre.perdant, 'PAIEMENT', "Paiement échoué",
                 "Le paiement de la récompense a échoué. Vous pouvez réessayer depuis votre espace.")
        return 'Paiement séquestre échoué'

    if montant != sequestre.montant_recompense:
        raise ErreurMetier("Le montant payé ne correspond pas au montant attendu.")
    maintenant = timezone.now()
    sequestre.statut = 'en_sequestre'
    sequestre.date_paiement = maintenant
    sequestre.date_limite_depot = echeance_depot(maintenant)
    sequestre.code_depot = _code_unique('DEP', 'code_depot')
    sequestre.code_retrait = _code_unique('RET', 'code_retrait')
    sequestre.save(update_fields=[
        'statut', 'date_paiement', 'date_limite_depot', 'code_depot', 'code_retrait', 'updated_at',
    ])
    if sequestre.declaration_perte_id:
        DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='en_verification')

    notifier(sequestre.perdant, 'SEQUESTRE', "Récompense en séquestre",
             "Votre paiement est sécurisé. La personne qui a trouvé votre pièce doit la déposer dans un "
             "commissariat avant le " + f"{timezone.localtime(sequestre.date_limite_depot):%d/%m/%Y à %H:%M}" +
             " ; vous serez prévenu avec votre code de retrait.")
    notifier(sequestre.inventeur, 'SEQUESTRE', "Récompense en séquestre",
             f"Le propriétaire a payé la récompense. Déposez la pièce dans un commissariat avant le "
             f"{timezone.localtime(sequestre.date_limite_depot):%d/%m/%Y à %H:%M} avec votre code de dépôt "
             f"{sequestre.code_depot}.")
    return 'Transaction séquestre confirmée'


# --- Paiement de la récompense -------------------------------------------------

def preparer_paiement_sequestre(sequestre, reference, lien):
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre.pk)
        if sequestre.statut_acces != 'accorde':
            raise ErreurMetier("La personne qui a trouvé la pièce doit d'abord vous ouvrir l'accès.")
        if sequestre.statut not in ('en_attente', 'echoue'):
            raise ErreurMetier("Cette transaction a déjà été payée.")
        sequestre.statut = 'en_attente'
        sequestre.reference_genius = reference
        sequestre.lien_paiement = lien
        sequestre.save(update_fields=['statut', 'reference_genius', 'lien_paiement', 'updated_at'])
    return sequestre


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


# --- Délai de dépôt ----------------------------------------------------------------

def traiter_delais_depot(maintenant=None):
    """
    À lancer régulièrement (commande verifier_delais_depot) :
    - rappel à la personne qui a trouvé la pièce avant l'échéance ;
    - remboursement du propriétaire si la pièce n'est pas déposée à temps.
    Renvoie (nombre de rappels, nombre de remboursements).
    """
    maintenant = maintenant or timezone.now()
    en_attente_de_depot = Transaction.objects.filter(
        statut='en_sequestre', active=True, depot__isnull=True, date_limite_depot__isnull=False,
    )

    rappels = 0
    seuil_rappel = maintenant + timedelta(hours=settings.RAPPEL_DEPOT_HEURES)
    for dossier in en_attente_de_depot.filter(
        rappel_depot_envoye=False, date_limite_depot__gt=maintenant, date_limite_depot__lte=seuil_rappel,
    ):
        notifier(dossier.inventeur, 'RDV', "Rappel : dépôt de la pièce",
                 f"Déposez la pièce avant le {timezone.localtime(dossier.date_limite_depot):%d/%m/%Y à %H:%M} "
                 f"avec votre code {dossier.code_depot}, sinon le propriétaire sera remboursé.")
        Transaction.objects.filter(pk=dossier.pk).update(rappel_depot_envoye=True)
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
    return rappels, remboursements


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


def rembourser(sequestre_id, motif=None):
    """
    Rembourse le perdant (pièce non déposée à temps, litige...). La perte
    repart en recherche ; la découverte est clôturée pour examen.
    """
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre_id)
        if sequestre.statut != 'en_sequestre':
            raise ErreurMetier("Seule une récompense en séquestre peut être remboursée.")
        depot = sequestre.depot_actuel
        if depot is not None and depot.statut == 'restituee':
            raise ErreurMetier("La pièce a déjà été restituée : la récompense ne peut plus être remboursée.")
        sequestre.statut = 'rembourse'
        sequestre.save(update_fields=['statut', 'updated_at'])
        if sequestre.declaration_perte_id:
            DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='en_recherche')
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
