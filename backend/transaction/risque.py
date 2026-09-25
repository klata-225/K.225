"""
Score de risque d'un compte (0 à 100) : repère les comportements qui méritent
un regard humain avant de verser de l'argent. Ce n'est jamais une décision
automatique : l'admin voit le score et ses raisons.
"""
from datetime import timedelta

from django.utils import timezone

from transaction.models import Retrait
from transaction.models.transaction import Transaction

SEUIL_A_SURVEILLER = 50


def evaluer(compte, maintenant=None):
    """Renvoie (score, [raisons])."""
    from commissariat.models import Depot
    from document.models import DeclarationDecouverte

    maintenant = maintenant or timezone.now()
    raisons = []
    score = 0

    trouvees_30j = DeclarationDecouverte.objects.filter(
        inventeur=compte, created_at__gte=maintenant - timedelta(days=30),
    ).count()
    if trouvees_30j >= 5:
        score += 30
        raisons.append(f"{trouvees_30j} pièces déclarées trouvées en 30 jours")

    refus = Transaction.objects.filter(perdant=compte, statut_acces='refuse').count()
    if refus >= 3:
        score += 30
        raisons.append(f"{refus} demandes refusées par les personnes qui détenaient les pièces")

    retraits_7j = Retrait.objects.filter(inventeur=compte, created_at__gte=maintenant - timedelta(days=7)).count()
    if retraits_7j >= 3:
        score += 20
        raisons.append(f"{retraits_7j} retraits en 7 jours")

    if compte.date_joined >= maintenant - timedelta(days=7) and Retrait.objects.filter(inventeur=compte).exists():
        score += 15
        raisons.append("retrait demandé moins de 7 jours après l'inscription")

    litiges = Depot.objects.filter(dossier__inventeur=compte, statut='litige').count()
    if litiges:
        score += 50
        raisons.append(f"{litiges} dépôt(s) en litige")

    if Retrait.objects.filter(inventeur=compte, statut='demande').exists() and not compte.identite_verifiee:
        score += 10
        raisons.append("retrait en attente, identité non vérifiée")

    return min(score, 100), raisons
