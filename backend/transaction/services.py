"""
Règles métier du séquestre et des frais d'annonce.

Toutes les opérations verrouillent la ligne concernée (select_for_update)
à l'intérieur d'une transaction de base de données.
"""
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

TENTATIVES_CODE_MAX = 5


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
    sequestre.statut = 'en_sequestre'
    sequestre.date_paiement = timezone.now()
    sequestre.code_restitution = generer_code_numerique(6)
    sequestre.save(update_fields=['statut', 'date_paiement', 'code_restitution', 'updated_at'])
    if sequestre.declaration_perte_id:
        DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='en_verification')

    notifier(sequestre.perdant, 'SEQUESTRE', "Récompense en séquestre",
             "Votre paiement est sécurisé. Consultez votre code de restitution dans votre espace "
             "et ne le communiquez qu'au moment de récupérer votre document.")
    notifier(sequestre.inventeur, 'SEQUESTRE', "Récompense en séquestre",
             "Le propriétaire a payé la récompense. Organisez la remise du document : "
             "il vous donnera un code de restitution à saisir dans votre espace.")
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


# --- Remise du document ------------------------------------------------------

def confirmer_remise(sequestre_id, inventeur, code):
    """L'inventeur saisit le code que le perdant lui a donné lors de l'échange."""
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre_id)
        if sequestre.inventeur_id != inventeur.pk:
            raise ErreurMetier("Seul l'inventeur peut confirmer la remise.")
        if sequestre.statut != 'en_sequestre':
            raise ErreurMetier("La récompense n'est pas en séquestre.")
        if sequestre.confirme_par_inventeur:
            return sequestre
        if sequestre.tentatives_code >= TENTATIVES_CODE_MAX:
            raise ErreurMetier("Trop de tentatives. Contactez le support KLATA.")
        if code != sequestre.code_restitution:
            sequestre.tentatives_code += 1
            sequestre.save(update_fields=['tentatives_code', 'updated_at'])
            # L'échec doit être enregistré : on sort de l'atomic avant de lever.
            erreur = ErreurMetier("Code de restitution incorrect.")
        else:
            erreur = None
            sequestre.confirme_par_inventeur = True
            sequestre.save(update_fields=['confirme_par_inventeur', 'updated_at'])
            _apres_confirmation(sequestre)
    if erreur:
        raise erreur
    return sequestre


def confirmer_reception(sequestre_id, perdant):
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre_id)
        if sequestre.perdant_id != perdant.pk:
            raise ErreurMetier("Seul le propriétaire peut confirmer la réception.")
        if sequestre.statut != 'en_sequestre':
            raise ErreurMetier("La récompense n'est pas en séquestre.")
        if not sequestre.confirme_par_perdant:
            sequestre.confirme_par_perdant = True
            sequestre.save(update_fields=['confirme_par_perdant', 'updated_at'])
            _apres_confirmation(sequestre)
    return sequestre


def _apres_confirmation(sequestre):
    if sequestre.remise_confirmee and sequestre.declaration_perte_id:
        DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='confirme')


# --- Décisions de l'administration ---------------------------------------------

def liberer(sequestre_id):
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre_id)
        if sequestre.statut != 'en_sequestre':
            raise ErreurMetier("Le séquestre n'est pas payé.")
        if not sequestre.remise_confirmee:
            raise ErreurMetier("La remise doit être confirmée par les deux parties avant la libération.")
        sequestre.statut = 'libere'
        sequestre.date_liberation = timezone.now()
        sequestre.save(update_fields=['statut', 'date_liberation', 'updated_at'])
        _cloturer_declarations(sequestre)
        notifier(sequestre.inventeur, 'LIBERATION', "Récompense libérée",
                 f"Votre récompense de {sequestre.montant_inventeur} FCFA a été libérée.")
    return sequestre


def rembourser(sequestre_id):
    """
    Rembourse le perdant (document jamais remis, litige...). La perte repart
    en recherche ; la découverte est clôturée pour examen.
    """
    with db_transaction.atomic():
        sequestre = Transaction.objects.select_for_update().get(pk=sequestre_id)
        if sequestre.statut != 'en_sequestre':
            raise ErreurMetier("Seule une récompense en séquestre peut être remboursée.")
        sequestre.statut = 'rembourse'
        sequestre.save(update_fields=['statut', 'updated_at'])
        if sequestre.declaration_perte_id:
            DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='en_recherche')
        if sequestre.declaration_decouverte_id:
            DeclarationDecouverte.objects.filter(pk=sequestre.declaration_decouverte_id).update(statut='cloture')
        notifier(sequestre.perdant, 'PAIEMENT', "Remboursement",
                 f"Votre paiement de {sequestre.montant_recompense} FCFA vous a été remboursé.")
    return sequestre


def _cloturer_declarations(sequestre):
    if sequestre.declaration_perte_id:
        DeclarationPerte.objects.filter(pk=sequestre.declaration_perte_id).update(statut='cloture')
    if sequestre.declaration_decouverte_id:
        DeclarationDecouverte.objects.filter(pk=sequestre.declaration_decouverte_id).update(statut='cloture')
