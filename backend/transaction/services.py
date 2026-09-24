"""
Règles métier du séquestre et des frais d'annonce.

Toutes les opérations verrouillent la ligne concernée (select_for_update)
à l'intérieur d'une transaction de base de données.
"""
from django.db import transaction as db_transaction
from django.utils import timezone

from base.utils import generer_code_numerique
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from notification.services import notifier
from transaction.models.paiement_declaration import PaiementDeclaration
from transaction.models.transaction import Transaction

TENTATIVES_CODE_MAX = 5


class ErreurMetier(Exception):
    """Opération refusée pour une raison métier (renvoyée en 400)."""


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
