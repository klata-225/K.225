"""
Tableau de bord du back-office (django-unfold) : chiffres réels, calculés à chaque visite.

`tableau_de_bord` est appelé par unfold (réglage UNFOLD['DASHBOARD_CALLBACK']) et
complète le contexte du gabarit templates/admin/index.html. Les fonctions `badge_*`
alimentent les pastilles du menu latéral.
"""
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.urls import reverse
from django.utils import timezone


def fcfa(montant):
    """12 500 FCFA (espaces insécables entre les milliers)."""
    valeur = int(montant or 0)
    return f"{valeur:,}".replace(',', ' ') + ' FCFA'


def nombre(valeur):
    return f"{int(valeur or 0):,}".replace(',', ' ')


def _somme(queryset, champ):
    return queryset.aggregate(total=Sum(champ))['total'] or Decimal('0')


def _tendance(actuel, precedent):
    """Évolution sur 30 jours, en texte (« +12 % ») et en style de pastille."""
    if not precedent:
        return ('Nouveau' if actuel else '—'), 'neutre'
    ecart = round((actuel - precedent) * 100 / precedent)
    if ecart > 0:
        return f'+{ecart} %', 'hausse'
    if ecart < 0:
        return f'{ecart} %', 'baisse'
    return '0 %', 'neutre'


def _lien(nom, filtre=''):
    return reverse(f'admin:{nom}_changelist') + filtre


# ---------------------------------------------------------------- pastilles du menu

def _compter(fonction):
    """Une pastille ne doit jamais casser le menu : en cas d'erreur, pas de pastille."""
    def pastille(request):
        try:
            valeur = fonction()
        except Exception:  # noqa: BLE001
            return None
        return valeur or None
    return pastille


def _retraits_a_traiter():
    from transaction.models import Retrait
    return Retrait.objects.filter(statut='demande').count()


def _reversements_a_verser():
    from transaction.models import ReversementPolice
    return ReversementPolice.objects.filter(statut='a_verser').count()


def _alertes_actives():
    from commissariat.models import Alerte
    return Alerte.objects.filter(statut='active').count()


def _identites_a_verifier():
    from compte.models import Compte
    return (
        Compte.objects.filter(identite_verifiee=False)
        .exclude(Q(piece_identite_recto='') | Q(piece_identite_recto__isnull=True))
        .count()
    )


badge_retraits = _compter(_retraits_a_traiter)
badge_reversements = _compter(_reversements_a_verser)
badge_alertes = _compter(_alertes_actives)
badge_identites = _compter(_identites_a_verifier)


# ---------------------------------------------------------------- tableau de bord

STATUTS_DOSSIER = {
    'en_attente': ('En attente de paiement', 'attente'),
    'en_sequestre': ('En séquestre', 'sequestre'),
    'libere': ('Rendu', 'ok'),
    'rembourse': ('Remboursé', 'neutre'),
    'echoue': ('Paiement échoué', 'erreur'),
}


def tableau_de_bord(request, context):
    from commissariat.models import Depot
    from document.models.perdu import DeclarationPerte
    from document.models.trouver import DeclarationDecouverte
    from transaction.models import Retrait, ReversementPolice
    from transaction.models.transaction import Transaction

    maintenant = timezone.now()
    il_y_a_30 = maintenant - timedelta(days=30)
    il_y_a_60 = maintenant - timedelta(days=60)

    # --- indicateurs
    sequestre = Transaction.objects.filter(statut='en_sequestre')
    pertes = DeclarationPerte.objects.all()
    trouves = DeclarationDecouverte.objects.all()
    rendus = Transaction.objects.filter(statut='libere')

    def periode(qs, champ='created_at'):
        return (
            qs.filter(**{f'{champ}__gte': il_y_a_30}).count(),
            qs.filter(**{f'{champ}__gte': il_y_a_60, f'{champ}__lt': il_y_a_30}).count(),
        )

    indicateurs = []
    for label, qs, champ, nom_admin in (
        ('Documents perdus déclarés', pertes, 'created_at', 'document_declarationperte'),
        ('Documents trouvés déclarés', trouves, 'created_at', 'document_declarationdecouverte'),
        ('Documents rendus', rendus, 'date_liberation', 'transaction_transaction'),
    ):
        actuel, precedent = periode(qs, champ)
        tendance, sens = _tendance(actuel, precedent)
        indicateurs.append({
            'label': label,
            'valeur': nombre(qs.count()),
            'mois': nombre(actuel),
            'tendance': tendance,
            'sens': sens,
            'lien': _lien(nom_admin),
        })

    # --- 14 derniers jours
    debut = (maintenant - timedelta(days=13)).date()

    def par_jour(qs):
        lignes = (
            qs.filter(created_at__date__gte=debut)
            .annotate(jour=TruncDate('created_at'))
            .values('jour')
            .annotate(n=Count('id'))
        )
        return {ligne['jour']: ligne['n'] for ligne in lignes}

    pertes_jour = par_jour(pertes)
    trouves_jour = par_jour(trouves)
    maximum = max([1, *pertes_jour.values(), *trouves_jour.values()])
    jours = []
    for i in range(14):
        jour = debut + timedelta(days=i)
        p, t = pertes_jour.get(jour, 0), trouves_jour.get(jour, 0)
        jours.append({
            'label': jour.strftime('%d'),
            'titre': f"{jour.strftime('%d/%m')} : {p} perdu(s), {t} trouvé(s)",
            'perdus': round(p * 100 / maximum),
            'trouves': round(t * 100 / maximum),
        })

    # --- à traiter
    retraits = Retrait.objects.filter(statut='demande')
    reversements = ReversementPolice.objects.filter(statut='a_verser')
    taches = [
        {
            'titre': 'Retraits à valider',
            'detail': f"{fcfa(_somme(retraits, 'montant'))} à verser",
            'nombre': retraits.count(),
            'icone': 'payments',
            'ton': 'vert',
            'lien': _lien('transaction_retrait', '?statut__exact=demande'),
        },
        {
            'titre': 'Identités à vérifier',
            'detail': 'Avant le premier versement',
            'nombre': _identites_a_verifier(),
            'icone': 'badge',
            'ton': 'bleu',
            'lien': _lien('compte_compte', '?identite_verifiee__exact=0'),
        },
        {
            'titre': 'Alertes des commissariats',
            'detail': 'Alertes actives',
            'nombre': _alertes_actives(),
            'icone': 'warning',
            'ton': 'orange',
            'lien': _lien('commissariat_alerte'),
        },
        {
            'titre': 'Reversements police',
            'detail': f"{fcfa(_somme(reversements, 'montant'))} à verser",
            'nombre': reversements.count(),
            'icone': 'account_balance',
            'ton': 'gris',
            'lien': _lien('transaction_reversementpolice', '?statut__exact=a_verser'),
        },
    ]

    # --- derniers dossiers
    dossiers = []
    for d in (
        Transaction.objects.select_related('declaration_perte__type_document', 'rdv_commissariat')
        .order_by('-created_at')[:6]
    ):
        statut, ton = STATUTS_DOSSIER.get(d.statut, (d.get_statut_display(), 'neutre'))
        dossiers.append({
            'code': d.code_depot or d.code_retrait or f'#{d.pk}',
            'document': str(d.declaration_perte.type_document) if d.declaration_perte_id else '—',
            'poste': d.rdv_commissariat.nom if d.rdv_commissariat_id else '—',
            'statut': statut,
            'ton': ton,
            'montant': fcfa(d.montant_recompense),
            'lien': reverse('admin:transaction_transaction_change', args=[d.pk]),
        })

    # --- commissariats les plus actifs
    postes = list(
        Depot.objects.values('commissariat__nom')
        .annotate(n=Count('id'))
        .order_by('-n')[:5]
    )
    plus_grand = postes[0]['n'] if postes else 1
    commissariats = [
        {'nom': p['commissariat__nom'], 'depots': p['n'], 'largeur': round(p['n'] * 100 / plus_grand)}
        for p in postes
    ]

    context.update({
        'kl_date': maintenant,
        'kl_sequestre': fcfa(_somme(sequestre, 'montant_recompense')),
        'kl_sequestre_dossiers': sequestre.count(),
        'kl_indicateurs': indicateurs,
        'kl_jours': jours,
        'kl_taches': taches,
        'kl_dossiers': dossiers,
        'kl_dossiers_lien': _lien('transaction_transaction'),
        'kl_commissariats': commissariats,
        'kl_part_police': fcfa(_somme(reversements, 'montant')),
    })
    return context
