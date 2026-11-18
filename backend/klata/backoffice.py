"""
Pages de section du back-office (design du prototype validé), avec les vraies données.

Une page par section : Documents, Argent, Commissariats, Comptes, Communication,
Paramètres. Chaque ligne ouvre la fiche Django complète (actions, historique,
modification) : ces pages résument et orientent, l'administration Django reste
l'outil de travail.

Réservé à l'équipe : chaque vue passe par admin.site.admin_view.
"""
import re
from datetime import date, timedelta

from django.contrib import admin
from django.core.paginator import Paginator
from django.db.models import Count, Q
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone

from klata.tableau_de_bord import _identites_a_verifier, _somme, fcfa, nombre

app_name = 'backoffice'


# ---------------------------------------------------------------- outils

def masquer(telephone):
    """+225 07 •• •• 18 : assez pour reconnaître, pas assez pour recopier."""
    chiffres = re.sub(r'\D', '', telephone or '')
    if len(chiffres) < 6:
        return telephone or '—'
    local = chiffres[-10:]
    return f'+225 {local[:2]} •• •• {local[-2:]}'


def sans_codes(texte):
    """Un SMS peut contenir un code de connexion : on masque les suites de chiffres."""
    return re.sub(r'\d{4,}', '••••', texte or '')


def initiales(nom):
    mots = [m for m in re.split(r'\s+', (nom or '').strip()) if m and not m[0].isdigit() and m[0] != '+']
    return ''.join(m[0] for m in mots[:2]).upper() or '•'


def nom_compte(compte):
    if not compte:
        return '—'
    nom = f'{compte.first_name} {compte.last_name}'.strip()
    return nom or compte.telephone


def lien_fiche(objet):
    meta = objet._meta
    return reverse(f'admin:{meta.app_label}_{meta.model_name}_change', args=[objet.pk])


def lien_liste(app_modele, filtre=''):
    return reverse(f'admin:{app_modele}_changelist') + filtre


def page(request, gabarit, titre, section, **contexte):
    context = {
        **admin.site.each_context(request),
        'title': titre,
        'kl_section': section,
        'kl_date': timezone.now(),
        **contexte,
    }
    return TemplateResponse(request, f'admin/klata/{gabarit}.html', context)


TONS_PERTE = {'en_recherche': 'bleu', 'match_trouve': 'ok', 'en_verification': 'attente', 'confirme': 'ok', 'cloture': 'neutre'}
TONS_TROUVE = {'en_attente': 'bleu', 'matche': 'ok', 'cloture': 'neutre'}
TONS_DOSSIER = {'en_attente': 'attente', 'en_sequestre': 'navy', 'libere': 'ok', 'rembourse': 'neutre', 'echoue': 'erreur'}


# ---------------------------------------------------------------- Documents

def documents(request):
    from document.models.perdu import DeclarationPerte
    from document.models.trouver import DeclarationDecouverte
    from document.models.type_document import TypeDocument
    from transaction.models.transaction import Transaction

    onglet = request.GET.get('onglet', 'perdus')
    if onglet not in ('perdus', 'trouves', 'correspondances'):
        onglet = 'perdus'
    q = request.GET.get('q', '').strip()
    statut = request.GET.get('statut', '')
    type_doc = request.GET.get('type', '')

    if onglet == 'perdus':
        qs = DeclarationPerte.objects.select_related('type_document').order_by('-created_at')
        if q:
            qs = qs.filter(Q(nom_proprietaire__icontains=q) | Q(telephone_contact__icontains=q) | Q(reference_suivi__icontains=q))
        choix = DeclarationPerte.StatutChoices.choices
        lien_export = lien_liste('document_declarationperte')
    elif onglet == 'trouves':
        qs = DeclarationDecouverte.objects.select_related('type_document', 'inventeur').order_by('-created_at')
        if q:
            qs = qs.filter(Q(nom_sur_document__icontains=q) | Q(inventeur__telephone__icontains=q))
        choix = DeclarationDecouverte._meta.get_field('statut').choices
        lien_export = lien_liste('document_declarationdecouverte')
    else:
        qs = Transaction.objects.select_related(
            'declaration_perte__type_document', 'perdant', 'rdv_commissariat'
        ).order_by('-created_at')
        if q:
            qs = qs.filter(
                Q(declaration_perte__nom_proprietaire__icontains=q) | Q(code_depot__icontains=q)
                | Q(code_retrait__icontains=q) | Q(perdant__telephone__icontains=q)
            )
        choix = Transaction.STATUT_CHOICES
        lien_export = lien_liste('transaction_transaction')

    if statut:
        qs = qs.filter(statut=statut)
    if type_doc:
        champ = 'declaration_perte__type_document__nom' if onglet == 'correspondances' else 'type_document__nom'
        qs = qs.filter(**{champ: type_doc})

    pagination = Paginator(qs, 20).get_page(request.GET.get('page'))
    lignes = []
    for o in pagination:
        if onglet == 'perdus':
            lignes.append({
                'ref': o.reference_suivi or f'PER-{o.pk}', 'doc': str(o.type_document), 'nom': o.nom_proprietaire,
                'tel': masquer(o.telephone_contact), 'date': o.date_perte, 'lieu': o.lieu_perte,
                'statut': o.get_statut_display(), 'ton': TONS_PERTE.get(o.statut, 'neutre'), 'lien': lien_fiche(o),
            })
        elif onglet == 'trouves':
            actif = o.frais_payes
            lignes.append({
                'ref': f'TRV-{o.pk}', 'doc': str(o.type_document), 'nom': o.nom_sur_document,
                'tel': masquer(getattr(o.inventeur, 'telephone', '')), 'date': o.date_decouverte, 'lieu': o.lieu_decouverte,
                'statut': o.get_statut_display() if actif else 'Non activée',
                'ton': TONS_TROUVE.get(o.statut, 'neutre') if actif else 'navy', 'lien': lien_fiche(o),
            })
        else:
            perte = o.declaration_perte
            lignes.append({
                'ref': o.code_depot or o.code_retrait or f'#{o.pk}',
                'doc': str(perte.type_document) if perte else '—',
                'nom': perte.nom_proprietaire if perte else '—',
                'tel': masquer(getattr(o.perdant, 'telephone', '')), 'date': o.created_at.date(),
                'lieu': o.rdv_commissariat.nom if o.rdv_commissariat_id else '—',
                'statut': o.get_statut_display(), 'ton': TONS_DOSSIER.get(o.statut, 'neutre'), 'lien': lien_fiche(o),
            })

    filtres = request.GET.copy()
    filtres.pop('page', None)

    return page(
        request, 'documents', 'Documents', 'documents',
        onglet=onglet, q=q, statut=statut, type_doc=type_doc,
        onglets=[
            {'cle': 'perdus', 'nom': 'Perdus', 'nombre': nombre(DeclarationPerte.objects.count())},
            {'cle': 'trouves', 'nom': 'Trouvés', 'nombre': nombre(DeclarationDecouverte.objects.count())},
            {'cle': 'correspondances', 'nom': 'Correspondances', 'nombre': nombre(Transaction.objects.count())},
        ],
        statuts=choix, types=TypeDocument.objects.order_by('nom'),
        lignes=lignes, pagination=pagination, filtres=filtres.urlencode(),
        lien_export=lien_export,
        titre_onglet={'perdus': 'Déclarations de perte', 'trouves': 'Documents trouvés', 'correspondances': 'Correspondances'}[onglet],
    )


# ---------------------------------------------------------------- Argent

OPERATEURS = {'orange': '#FF7900', 'mtn': '#FFCB05', 'wave': '#1DC8F2', 'moov': '#0066B3'}


def argent(request):
    from transaction import portefeuille
    from transaction.models import Retrait, ReversementPolice
    from transaction.models.transaction import Transaction

    sequestre = Transaction.objects.filter(statut='en_sequestre')
    retraits = Retrait.objects.filter(statut='demande').select_related('inventeur').order_by('created_at')
    a_verser = ReversementPolice.objects.filter(statut='a_verser')

    lignes_retraits = []
    for r in retraits[:20]:
        compte = r.inventeur
        lignes_retraits.append({
            'nom': nom_compte(compte), 'initiales': initiales(nom_compte(compte)),
            'operateur': r.get_operateur_display(), 'couleur': OPERATEURS.get(r.operateur, '#94A3B8'),
            'tel': masquer(r.telephone), 'verifiee': bool(getattr(compte, 'identite_verifiee', False)),
            'montant': fcfa(r.montant), 'demande_le': r.created_at, 'lien': lien_fiche(r),
            'solde': fcfa(portefeuille.solde(compte)) if compte else '—',
        })

    reversements = [
        {
            'poste': v.commissariat.nom, 'periode': v.created_at, 'rendus': v.nombre_dossiers,
            'statut': v.get_statut_display(), 'ton': {'a_verser': 'navy', 'verse': 'ok'}.get(v.statut, 'neutre'),
            'montant': fcfa(v.montant), 'lien': lien_fiche(v),
        }
        for v in ReversementPolice.objects.select_related('commissariat').order_by('-created_at')[:10]
    ]

    return page(
        request, 'argent', 'Dossiers et argent', 'argent',
        sequestre=fcfa(_somme(sequestre, 'montant_recompense')), sequestre_nb=sequestre.count(),
        retraits_total=fcfa(_somme(retraits, 'montant')), retraits_nb=retraits.count(),
        police_total=fcfa(_somme(a_verser, 'montant')), police_nb=a_verser.count(),
        retraits=lignes_retraits, reversements=reversements,
        lien_retraits=lien_liste('transaction_retrait', '?statut__exact=demande'),
        lien_reversements=lien_liste('transaction_reversementpolice'),
        lien_dossiers=lien_liste('transaction_transaction'),
    )


# ---------------------------------------------------------------- Commissariats

def commissariats(request):
    from commissariat.models import Agent, Alerte, Commissariat, Depot
    from transaction.models.transaction import Transaction

    aujourdhui = timezone.localdate()
    en_garde = dict(Depot.objects.filter(statut='en_garde').values_list('commissariat').annotate(n=Count('id')))
    agents = dict(Agent.objects.values_list('commissariat').annotate(n=Count('id')))
    prevus = dict(
        Transaction.objects.filter(rdv_date__date__gte=aujourdhui, statut='en_sequestre', depot__isnull=True)
        .values_list('rdv_commissariat').annotate(n=Count('id'))
    )
    alertes_par_poste = dict(
        Alerte.objects.filter(statut='active').values_list('agent__commissariat').annotate(n=Count('id'))
    )

    postes = []
    for c in Commissariat.objects.select_related('ville').filter(active=True):
        postes.append({
            'nom': c.nom, 'ville': getattr(c.ville, 'nom', ''), 'quartier': c.quartier,
            'garde': en_garde.get(c.pk, 0), 'prevus': prevus.get(c.pk, 0), 'agents': agents.get(c.pk, 0),
            'alertes': alertes_par_poste.get(c.pk, 0), 'ouvert': c.ouvert,
            'lien': lien_fiche(c), 'registre': lien_liste('commissariat_depot', f'?commissariat__id__exact={c.pk}'),
        })
    postes.sort(key=lambda p: (-p['garde'], -p['prevus'], p['nom']))

    alertes = [
        {
            'titre': f'{a.type_document} · {a.nom_proprietaire}',
            'detail': f"{a.get_gravite_display()} · {a.agent.commissariat.nom}", 'lien': lien_fiche(a),
        }
        for a in Alerte.objects.filter(statut__in=['active', 'en_cours'])
        .select_related('agent__commissariat').order_by('-created_at')[:8]
    ]

    return page(
        request, 'commissariats', 'Commissariats', 'commissariats',
        chiffres=[
            {'label': 'Commissariats actifs', 'valeur': nombre(len(postes))},
            {'label': 'Agents inscrits', 'valeur': nombre(Agent.objects.count())},
            {'label': 'Documents en garde', 'valeur': nombre(sum(en_garde.values()))},
            {'label': 'Dépôts prévus aujourd’hui', 'valeur': nombre(
                Transaction.objects.filter(rdv_date__date=aujourdhui).count())},
        ],
        postes=postes[:24], alertes=alertes,
        lien_ajout=reverse('admin:commissariat_commissariat_add'),
        lien_alertes=lien_liste('commissariat_alerte'),
    )


# ---------------------------------------------------------------- Comptes

def comptes(request):
    from base.fichiers import chemin_lien
    from compte.models import Compte
    from transaction import portefeuille

    q = request.GET.get('q', '').strip()

    a_verifier = (
        Compte.objects.filter(identite_verifiee=False)
        .exclude(Q(piece_identite_recto='') | Q(piece_identite_recto__isnull=True))
        .order_by('date_joined')[:6]
    )
    identites = [
        {
            'nom': nom_compte(c), 'tel': masquer(c.telephone), 'solde': fcfa(portefeuille.solde(c)),
            'recto': chemin_lien(c.piece_identite_recto.name) if c.piece_identite_recto else '',
            'verso': chemin_lien(c.piece_identite_verso.name) if c.piece_identite_verso else '',
            'lien': lien_fiche(c),
        }
        for c in a_verifier
    ]

    qs = Compte.objects.filter(is_staff=False).annotate(
        pertes=Count('declarations_perte', distinct=True),
        trouves=Count('declarations_decouverte', distinct=True),
    ).order_by('-date_joined')
    if q:
        qs = qs.filter(Q(telephone__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q))
    pagination = Paginator(qs, 15).get_page(request.GET.get('page'))

    citoyens = []
    for c in pagination:
        if c.identite_verifiee:
            identite, ton = 'Vérifiée', 'ok'
        elif c.piece_identite_recto:
            identite, ton = 'En vérification', 'attente'
        else:
            identite, ton = 'Non envoyée', 'neutre'
        morceaux = []
        if c.trouves:
            morceaux.append(f"{c.trouves} trouvé{'s' if c.trouves > 1 else ''}")
        if c.pertes:
            morceaux.append(f"{c.pertes} perdu{'s' if c.pertes > 1 else ''}")
        citoyens.append({
            'nom': nom_compte(c), 'initiales': initiales(nom_compte(c)), 'tel': masquer(c.telephone),
            'declarations': ', '.join(morceaux) or '—', 'identite': identite, 'ton': ton,
            'solde': fcfa(portefeuille.solde(c)), 'date': c.date_joined, 'lien': lien_fiche(c),
        })

    return page(
        request, 'comptes', 'Comptes', 'comptes',
        identites=identites, identites_nb=_identites_a_verifier(),
        citoyens=citoyens, pagination=pagination, q=q,
        lien_identites=lien_liste('compte_compte', '?identite_verifiee__exact=0'),
        lien_comptes=lien_liste('compte_compte'),
    )


# ---------------------------------------------------------------- Communication

def communication(request):
    from notification.models import EnvoiSMS, Notification
    from temoignage.models import Temoignage

    aujourdhui = timezone.localdate()
    semaine = timezone.now() - timedelta(days=7)
    sms_semaine = EnvoiSMS.objects.filter(created_at__gte=semaine)
    total = sms_semaine.count()
    envoyes = sms_semaine.filter(statut='envoye').count()
    taux = f'{round(envoyes * 100 / total, 1)} %'.replace('.', ',') if total else '—'

    tons_sms = {'envoye': 'ok', 'en_attente': 'attente', 'abandonne': 'erreur'}
    sms = [
        {
            'tel': masquer(s.telephone), 'texte': sans_codes(s.texte)[:70], 'heure': s.envoye_le or s.created_at,
            'statut': s.get_statut_display(), 'ton': tons_sms.get(s.statut, 'neutre'), 'lien': lien_fiche(s),
        }
        for s in EnvoiSMS.objects.order_by('-created_at')[:12]
    ]

    temoignages = [
        {
            'nom': nom_compte(t.auteur), 'initiales': initiales(nom_compte(t.auteur)),
            'note': t.note, 'role': t.get_role_display(), 'texte': t.texte, 'publie': t.publie, 'lien': lien_fiche(t),
        }
        for t in Temoignage.objects.select_related('auteur').order_by('-created_at')[:6]
    ]

    return page(
        request, 'communication', 'Communication', 'communication',
        chiffres=[
            {'label': 'SMS envoyés aujourd’hui', 'valeur': nombre(
                EnvoiSMS.objects.filter(statut='envoye', envoye_le__date=aujourdhui).count())},
            {'label': 'Taux de réussite (7 jours)', 'valeur': taux},
            {'label': 'SMS en échec', 'valeur': nombre(EnvoiSMS.objects.filter(statut='abandonne').count())},
            {'label': 'Notifications non lues', 'valeur': nombre(Notification.objects.filter(is_read=False).count())},
        ],
        sms=sms, temoignages=temoignages,
        lien_sms=lien_liste('notification_envoisms'), lien_temoignages=lien_liste('temoignage_temoignage'),
    )


# ---------------------------------------------------------------- Paramètres

def parametres(request):
    from document.models.type_document import TypeDocument
    from localisation.models import JourFerie, Ville

    tarifs = [
        {
            'doc': str(t), 'total': fcfa(t.montant_recompense), 'inventeur': fcfa(t.montant_inventeur),
            'police': fcfa(t.part_police), 'klata': fcfa(t.commission_klata), 'lien': lien_fiche(t),
        }
        for t in TypeDocument.objects.order_by('montant_recompense', 'nom')
    ]
    annee = timezone.localdate().year
    villes = [
        {'nom': v.nom, 'actif': v.service_disponible, 'lien': lien_fiche(v)}
        for v in Ville.objects.order_by('-service_disponible', '-population', 'nom')[:10]
    ]
    feries = [
        {'date': j.date, 'nom': j.libelle, 'passe': j.date < date.today(), 'lien': lien_fiche(j)}
        for j in JourFerie.objects.filter(date__year=annee).order_by('date')
    ]

    return page(
        request, 'parametres', 'Paramètres', 'parametres',
        tarifs=tarifs, villes=villes, feries=feries, annee=annee,
        villes_actives=Ville.objects.filter(service_disponible=True).count(),
        lien_types=lien_liste('document_typedocument'), lien_villes=lien_liste('localisation_ville'),
        lien_feries=lien_liste('localisation_jourferie'),
    )


urlpatterns = [
    path('documents/', admin.site.admin_view(documents), name='documents'),
    path('argent/', admin.site.admin_view(argent), name='argent'),
    path('commissariats/', admin.site.admin_view(commissariats), name='commissariats'),
    path('comptes/', admin.site.admin_view(comptes), name='comptes'),
    path('communication/', admin.site.admin_view(communication), name='communication'),
    path('parametres/', admin.site.admin_view(parametres), name='parametres'),
]
