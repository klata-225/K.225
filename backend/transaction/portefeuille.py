"""
Portefeuille de la personne qui a trouvé des pièces : récompenses libérées,
moins les retraits demandés ou payés. Les retraits sont traités à la main par
l'administration en attendant l'API de versement Genius Pay.

Un retrait vers un autre numéro que celui du compte exige un code envoyé par
SMS au téléphone du compte (envoyer_code_retrait) : un jeton de connexion volé
ne suffit pas à détourner les gains vers le numéro d'un tiers.
"""
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction as db_transaction
from django.db.models import Sum
from django.utils import timezone

from base.utils import normaliser_telephone
from notification.services import notifier
from transaction.models import Retrait, Transaction


class ErreurRetrait(Exception):
    pass


class ErreurCodeRetrait(ErreurRetrait):
    """Code SMS absent ou faux pour un retrait vers un autre numéro."""


MESSAGE_CODE_REQUIS = (
    "Ce numéro n'est pas celui de votre compte : saisissez le code reçu par SMS sur votre téléphone."
)
MESSAGE_CODE_FAUX = "Code invalide ou expiré. Demandez un nouveau code."


def envoyer_code_retrait(compte):
    """
    Envoie au téléphone du compte un code à 6 chiffres qui autorise un retrait
    vers un autre numéro. Mêmes limites que les codes de connexion (compte/otp.py).
    Lève ErreurOTP (limites) ou ErreurEnvoiSMS (prestataire).
    """
    from base.sms import envoyer_sms
    from compte.otp import demander_code

    code = demander_code(compte.telephone, usage='retrait')
    # Envoi direct, hors file : la personne attend le code pour finir sa demande
    envoyer_sms(compte.telephone, f"KLATA : votre code pour un retrait vers un autre numéro est {code}. "
                                  f"Il expire dans {settings.OTP_VALIDITE_MINUTES} minutes. Ne le donnez à personne.")
    return code


def _somme(queryset, champ):
    return queryset.aggregate(total=Sum(champ))['total'] or Decimal('0')


def solde(compte):
    gagne = _somme(Transaction.objects.filter(inventeur=compte, statut='libere'), 'montant_inventeur')
    retire = _somme(Retrait.objects.filter(inventeur=compte, statut__in=('demande', 'paye')), 'montant')
    a_venir = _somme(Transaction.objects.filter(inventeur=compte, statut='en_sequestre', active=True),
                     'montant_inventeur')
    return {
        'disponible': gagne - retire,
        'a_venir': a_venir,
        'total_gagne': gagne,
        'total_retire': _somme(Retrait.objects.filter(inventeur=compte, statut='paye'), 'montant'),
        'retraits_en_cours': _somme(Retrait.objects.filter(inventeur=compte, statut='demande'), 'montant'),
        'retrait_minimum': Decimal(settings.RETRAIT_MINIMUM),
    }


def demander_retrait(compte, montant, operateur, telephone, code=None):
    """
    Crée une demande de retrait si le solde le permet (compte verrouillé : pas de
    double retrait). Vers un autre numéro que celui du compte, `code` doit être
    le code envoyé par envoyer_code_retrait.
    """
    montant = Decimal(montant)
    if not (compte.piece_identite_recto and compte.piece_identite_verso):
        raise ErreurRetrait(
            "Ajoutez votre pièce d'identité (recto et verso) dans votre profil : KLATA la vérifie avant "
            "le premier versement."
        )
    if montant < settings.RETRAIT_MINIMUM:
        raise ErreurRetrait(f"Le retrait minimum est de {settings.RETRAIT_MINIMUM} FCFA.")
    if normaliser_telephone(telephone) != normaliser_telephone(compte.telephone):
        if montant > solde(compte)['disponible']:
            # Avant de consommer le code : il resterait utilisable pour un montant correct
            raise ErreurRetrait("Solde insuffisant.")
        if not code:
            raise ErreurCodeRetrait(MESSAGE_CODE_REQUIS)
        from compte.otp import verifier_code
        # Hors de la transaction ci-dessous : un essai faux reste compté même si la demande échoue
        if verifier_code(compte.telephone, str(code).strip(), usage='retrait') is None:
            raise ErreurCodeRetrait(MESSAGE_CODE_FAUX)
    with db_transaction.atomic():
        get_user_model().objects.select_for_update().get(pk=compte.pk)
        if montant > solde(compte)['disponible']:
            raise ErreurRetrait("Solde insuffisant.")
        return Retrait.objects.create(inventeur=compte, montant=montant, operateur=operateur, telephone=telephone)


def marquer_paye(retrait, admin, reference=''):
    with db_transaction.atomic():
        retrait = Retrait.objects.select_for_update().get(pk=retrait.pk)
        if retrait.statut != 'demande':
            raise ErreurRetrait("Ce retrait a déjà été traité.")
        if not retrait.inventeur.identite_verifiee:
            raise ErreurRetrait("Vérifiez d'abord la pièce d'identité de cette personne (fiche du compte).")
        retrait.statut = 'paye'
        retrait.reference_operateur = reference
        retrait.traite_par = admin
        retrait.traite_le = timezone.now()
        retrait.save(update_fields=['statut', 'reference_operateur', 'traite_par', 'traite_le', 'updated_at'])
        notifier(retrait.inventeur, 'PAIEMENT', "Retrait effectué",
                 f"Votre retrait de {retrait.montant} FCFA vers {retrait.get_operateur_display()} a été effectué.")
    return retrait


def rejeter(retrait, admin, motif):
    with db_transaction.atomic():
        retrait = Retrait.objects.select_for_update().get(pk=retrait.pk)
        if retrait.statut != 'demande':
            raise ErreurRetrait("Ce retrait a déjà été traité.")
        retrait.statut = 'rejete'
        retrait.motif_rejet = motif
        retrait.traite_par = admin
        retrait.traite_le = timezone.now()
        retrait.save(update_fields=['statut', 'motif_rejet', 'traite_par', 'traite_le', 'updated_at'])
        notifier(retrait.inventeur, 'PAIEMENT', "Retrait rejeté",
                 f"Votre retrait de {retrait.montant} FCFA n'a pas pu être effectué : {motif}. "
                 f"Le montant est de nouveau disponible dans votre solde.")
    return retrait


def argent_en_jeu(compte):
    """
    Raison (texte) pour laquelle le compte a encore de l'argent ou un dossier en
    jeu, ou None. Sert à refuser la suppression du compte et à ne pas purger la
    pièce d'identité d'un compte qui peut encore être payé.
    """
    from django.db.models import Q

    en_cours = Transaction.objects.filter(Q(perdant=compte) | Q(inventeur=compte)).filter(
        Q(statut='en_sequestre') | Q(active=True, statut_acces__in=('demande', 'accorde'))
    ).exclude(statut__in=('libere', 'rembourse'))
    if en_cours.exists():
        return "Vous avez un dossier en cours : attendez qu'il soit terminé ou annulez-le."
    if Retrait.objects.filter(inventeur=compte, statut='demande').exists():
        return "Un retrait est en cours de traitement : attendez qu'il soit effectué."
    if solde(compte)['disponible'] > 0:
        return "Il reste de l'argent sur votre solde : retirez-le d'abord."
    return None
