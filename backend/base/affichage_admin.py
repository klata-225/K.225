"""
Petits éléments d'affichage du back-office, au style du prototype validé :
étiquettes de couleur et cellule « personne » (initiales, nom, numéro).
"""
import re

from django.utils.html import format_html

TONS = {
    'ok': ('#ECFDF5', '#047857'),
    'attente': ('#FEF3EC', '#9A3412'),
    'erreur': ('#FFF1F2', '#BE123C'),
    'navy': ('#0A2463', '#FFFFFF'),
    'bleu': ('#EEF2FA', '#0A2463'),
    'neutre': ('#F1F5F9', '#475569'),
}


def pastille(texte, ton='neutre'):
    fond, couleur = TONS.get(ton, TONS['neutre'])
    return format_html(
        '<span style="display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:999px;'
        'font-size:12px;font-weight:700;white-space:nowrap;background:{};color:{}">{}</span>',
        fond, couleur, texte,
    )


def telephone_lisible(telephone):
    """+2250708176220 → +225 07 08 17 62 20"""
    chiffres = re.sub(r'\D', '', telephone or '')
    if len(chiffres) >= 10:
        local = chiffres[-10:]
        return '+225 ' + ' '.join(local[i:i + 2] for i in range(0, 10, 2))
    return telephone or '—'


def initiales(nom):
    mots = [m for m in (nom or '').split() if m[:1].isalpha()]
    return ''.join(m[0] for m in mots[:2]).upper()


def personne(nom, telephone):
    """Cellule de liste : rond avec initiales, nom en gras, numéro lisible dessous."""
    lettres = initiales(nom)
    return format_html(
        '<span style="display:inline-flex;align-items:center;gap:12px">'
        '<span style="width:38px;height:38px;border-radius:999px;background:#EEF2FA;color:#0A2463;display:inline-flex;'
        'align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0">{}</span>'
        '<span style="display:flex;flex-direction:column;line-height:1.3">'
        '<span style="font-weight:700;color:#0F172A">{}</span>'
        '<span style="font-size:12px;color:#64748B;font-family:\'JetBrains Mono\',monospace">{}</span>'
        '</span></span>',
        lettres or '•', nom or 'Nom non renseigné', telephone_lisible(telephone),
    )


TUILES = {
    'vert': ('#ECFDF5', '#047857'),
    'orange': ('#FEF3EC', '#C2410C'),
    'bleu': ('#EEF2FA', '#0A2463'),
}


def document(nom, ton='bleu', icone='description'):
    """Cellule de liste : tuile de couleur avec une icône, puis le type de document."""
    fond, couleur = TUILES.get(ton, TUILES['bleu'])
    return format_html(
        '<span style="display:inline-flex;align-items:center;gap:12px">'
        '<span style="width:38px;height:38px;border-radius:12px;background:{};color:{};display:inline-flex;'
        'align-items:center;justify-content:center;flex-shrink:0">'
        '<span class="material-symbols-outlined" style="font-size:20px" aria-hidden="true">{}</span></span>'
        '<span style="font-weight:700;color:#0F172A">{}</span></span>',
        fond, couleur, icone, nom,
    )


def lieu_et_date(lieu, jour):
    """Cellule de liste : le lieu, et la date en petit dessous."""
    return format_html(
        '<span style="display:flex;flex-direction:column;line-height:1.3">'
        '<span style="font-weight:600;color:#0F172A">{}</span>'
        '<span style="font-size:12px;color:#64748B">{}</span></span>',
        lieu or '—', jour.strftime('%d/%m/%Y') if jour else '',
    )


def texte_fort(texte):
    return format_html('<span style="font-weight:700;color:#0F172A">{}</span>', texte or '—')
