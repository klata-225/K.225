"""
Rapprochement des paiements : contrôle chaque nuit que l'argent reçu et l'état
des dossiers concordent. Chaque écart est journalisé en erreur (et remonte dans
Sentry s'il est activé) pour être traité à la main.

Contrôles internes, disponibles dès maintenant. La comparaison avec les
relevés Genius Pay (paiements reçus chez le prestataire mais jamais notifiés)
viendra avec l'API live : voir docs/A_FAIRE_AVANT_PRODUCTION.md.
"""
import logging
from decimal import Decimal

from django.db.models import Q, Sum

from transaction.models import ReferencePaiement, Retrait
from transaction.models.transaction import Transaction

logger = logging.getLogger('klata.rapprochement')

STATUTS_PAYES = ('en_sequestre', 'libere', 'rembourse')


def anomalies():
    """Liste des écarts : [{'type', 'objet', 'detail'}]."""
    ecarts = []

    # Dossier consigné sans paiement réussi (ni pour lui, ni pour son pack)
    for dossier in Transaction.objects.filter(statut__in=STATUTS_PAYES).select_related('lot'):
        recu = ReferencePaiement.objects.filter(statut='reussi').filter(
            Q(dossier=dossier) | (Q(lot_id=dossier.lot_id) if dossier.lot_id else Q(pk__in=[]))
        )
        if not recu.exists():
            ecarts.append({'type': 'paye_sans_paiement', 'objet': f'dossier {dossier.pk}',
                           'detail': f"statut {dossier.statut} sans paiement reçu"})

    # Paiement reçu sur un dossier qui n'est pas consigné
    for ref in ReferencePaiement.objects.filter(statut='reussi', dossier__isnull=False).select_related('dossier'):
        if ref.dossier.statut not in STATUTS_PAYES:
            ecarts.append({'type': 'paiement_non_applique', 'objet': f'référence {ref.reference}',
                           'detail': f"dossier {ref.dossier_id} resté « {ref.dossier.statut} »"})
        elif not ref.dossier.lot_id and ref.montant != ref.dossier.montant_recompense:
            ecarts.append({'type': 'montant_different', 'objet': f'référence {ref.reference}',
                           'detail': f"reçu {ref.montant} FCFA, récompense {ref.dossier.montant_recompense} FCFA"})

    # Frais d'annonce payés mais non appliqués
    for ref in ReferencePaiement.objects.filter(statut='reussi', paiement_declaration__isnull=False).select_related(
        'paiement_declaration'
    ):
        if ref.paiement_declaration.statut != 'paye':
            ecarts.append({'type': 'frais_non_appliques', 'objet': f'référence {ref.reference}',
                           'detail': f"paiement de frais {ref.paiement_declaration_id} « {ref.paiement_declaration.statut} »"})

    # Paiements en double, à rembourser
    for ref in ReferencePaiement.objects.filter(statut='doublon'):
        ecarts.append({'type': 'doublon_a_rembourser', 'objet': f'référence {ref.reference}',
                       'detail': f"{ref.montant} FCFA payés en double"})

    # Plus retiré que gagné
    gains = dict(
        Transaction.objects.filter(statut='libere').values_list('inventeur').annotate(total=Sum('montant_inventeur'))
    )
    retraits = Retrait.objects.filter(statut__in=('demande', 'paye')).values_list('inventeur').annotate(total=Sum('montant'))
    for inventeur, total in retraits:
        if total > gains.get(inventeur, Decimal('0')):
            ecarts.append({'type': 'solde_negatif', 'objet': f'compte {inventeur}',
                           'detail': f"retraits {total} FCFA pour {gains.get(inventeur, 0)} FCFA gagnés"})
    return ecarts


def rapprocher():
    """Journalise chaque écart ; renvoie la liste."""
    ecarts = anomalies()
    for ecart in ecarts:
        logger.error("Rapprochement des paiements — %s : %s (%s)", ecart['type'], ecart['objet'], ecart['detail'])
    if not ecarts:
        logger.info("Rapprochement des paiements : aucun écart.")
    return ecarts

