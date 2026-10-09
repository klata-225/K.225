"""
Tableau de bord KLATA (équipe interne) : santé des postes, dossiers en retard,
indicateurs d'activité et points à traiter. Réservé aux comptes « staff ».
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Max, Q, Sum
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from commissariat.models import Commissariat, Depot, Inventaire
from document.models import DeclarationDecouverte, DeclarationPerte
from notification.models import EnvoiSMS
from transaction import reversement
from transaction.models import Retrait, ReversementPolice
from transaction.models.transaction import Transaction
from transaction.rapprochement import anomalies
from transaction.risque import SEUIL_A_SURVEILLER, evaluer


def _entier(valeur):
    return int(valeur or 0)


def indicateurs(maintenant):
    payes = Transaction.objects.filter(statut__in=('en_sequestre', 'libere', 'rembourse'))
    liberes = Transaction.objects.filter(statut='libere')
    delai = liberes.filter(date_paiement__isnull=False, date_liberation__isnull=False).aggregate(
        moyen=Avg(ExpressionWrapper(F('date_liberation') - F('date_paiement'), output_field=DurationField()))
    )['moyen']
    nombre_payes = payes.count()
    return {
        'pertes_declarees': DeclarationPerte.objects.count(),
        'pieces_trouvees': DeclarationDecouverte.objects.count(),
        'dossiers': Transaction.objects.count(),
        'dossiers_payes': nombre_payes,
        'restitutions': liberes.count(),
        'remboursements': payes.filter(statut='rembourse').count(),
        # Part des dossiers payés qui finissent par une restitution
        'taux_restitution': round(liberes.count() * 100 / nombre_payes, 1) if nombre_payes else None,
        'delai_moyen_restitution_heures': round(delai.total_seconds() / 3600, 1) if delai else None,
        'commissions_encaissees': _entier(liberes.aggregate(total=Sum('commission_klata'))['total']),
        'recompenses_versees': _entier(liberes.aggregate(total=Sum('montant_inventeur'))['total']),
        # Parts de la police des pièces rendues : ce qui reste à reverser aux commissariats, et ce qui l'a été
        'parts_police_dues': _entier(reversement.parts_dues().aggregate(total=Sum('part_police'))['total']),
        'parts_police_versees': _entier(
            ReversementPolice.objects.filter(statut='verse').aggregate(total=Sum('montant'))['total']
        ),
        'sommes_en_sequestre': _entier(payes.filter(statut='en_sequestre').aggregate(total=Sum('montant_recompense'))['total']),
        'restitutions_30_jours': liberes.filter(date_liberation__gte=maintenant - timedelta(days=30)).count(),
    }


def a_traiter(maintenant):
    # Comptes où il y a de l'argent en jeu ou des signaux à vérifier
    comptes = get_user_model().objects.filter(
        Q(retraits__statut='demande')
        | Q(transactions_decouverte__statut__in=('en_sequestre', 'libere'))
        | Q(transactions_perte__statut_acces='refuse')
        | Q(declarations_decouverte__created_at__gte=maintenant - timedelta(days=30))
    ).distinct()
    a_risque = []
    for compte in comptes[:500]:
        score, raisons = evaluer(compte, maintenant)
        if score >= SEUIL_A_SURVEILLER:
            a_risque.append({'compte': compte.pk, 'telephone': compte.telephone, 'score': score, 'raisons': raisons})
    retraits = Retrait.objects.filter(statut='demande')
    return {
        'retraits_en_attente': retraits.count(),
        'retraits_montant': _entier(retraits.aggregate(total=Sum('montant'))['total']),
        'identites_a_verifier': get_user_model().objects.filter(
            identite_verifiee=False, retraits__statut='demande'
        ).distinct().count(),
        'sms_abandonnes': EnvoiSMS.objects.filter(statut='abandonne').count(),
        'ecarts_paiement': len(anomalies()),
        'depots_en_litige': Depot.objects.filter(statut='litige').count(),
        # Reversements préparés dont le transfert reste à faire
        'reversements_police_a_verser': ReversementPolice.objects.filter(statut='a_verser').count(),
        'comptes_a_risque': sorted(a_risque, key=lambda c: -c['score'])[:20],
    }


def postes(maintenant):
    il_y_a_7j = maintenant - timedelta(days=7)
    il_y_a_30j = maintenant - timedelta(days=30)
    lignes = Commissariat.objects.filter(active=True).annotate(
        en_garde=Count('depots', filter=Q(depots__statut='en_garde'), distinct=True),
        en_garde_7j=Count('depots', filter=Q(depots__statut='en_garde', depots__date_depot__lte=il_y_a_7j), distinct=True),
        depots_30j=Count('depots', filter=Q(depots__date_depot__gte=il_y_a_30j), distinct=True),
        restitutions_30j=Count('depots', filter=Q(depots__date_restitution__gte=il_y_a_30j), distinct=True),
        agents_actifs=Count('agents', filter=Q(agents__active=True), distinct=True),
        derniere_activite=Max('depots__updated_at'),
    ).order_by('-en_garde', 'code')
    derniers_inventaires = dict(
        Inventaire.objects.values('commissariat').annotate(dernier=Max('created_at')).values_list('commissariat', 'dernier')
    )
    # Part de la police des pièces rendues par chaque poste (requête à part : pas de doublons de jointure)
    parts_police = dict(
        reversement.parts_dues().values('depot__commissariat').annotate(
            total=Sum('part_police')
        ).values_list('depot__commissariat', 'total')
    )
    return [
        {
            'id': poste.pk, 'code': poste.code, 'libelle': poste.libelle,
            'part_police_due': _entier(parts_police.get(poste.pk)),
            'en_garde': poste.en_garde, 'en_garde_plus_7_jours': poste.en_garde_7j,
            'depots_30_jours': poste.depots_30j, 'restitutions_30_jours': poste.restitutions_30j,
            'agents_actifs': poste.agents_actifs, 'derniere_activite': poste.derniere_activite,
            'dernier_inventaire': derniers_inventaires.get(poste.pk),
        }
        for poste in lignes
        if poste.agents_actifs or poste.en_garde or poste.depots_30j or parts_police.get(poste.pk)
    ]


def dossiers_en_retard(maintenant):
    retards = Transaction.objects.filter(
        statut='en_sequestre', active=True, depot__isnull=True, date_limite_depot__lte=maintenant + timedelta(hours=12),
    ).order_by('date_limite_depot')[:50]
    return [
        {'dossier': d.pk, 'code_depot': d.code_depot, 'date_limite_depot': d.date_limite_depot,
         'depassee': d.date_limite_depot <= maintenant}
        for d in retards
    ]


class SupervisionView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        maintenant = timezone.now()
        return Response({
            'genere_le': maintenant,
            'indicateurs': indicateurs(maintenant),
            'a_traiter': a_traiter(maintenant),
            'postes': postes(maintenant),
            'dossiers_en_retard': dossiers_en_retard(maintenant),
        })
