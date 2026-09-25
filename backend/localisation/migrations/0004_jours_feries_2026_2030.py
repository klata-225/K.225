"""
Jours fériés de Côte d'Ivoire à date fixe et fêtes chrétiennes mobiles,
de 2026 à 2030. Les fêtes musulmanes (Aïd el-Fitr, Tabaski, Maouloud,
lendemain de la Nuit du Destin) dépendent de l'observation de la lune :
elles sont ajoutées dans l'administration à leur annonce officielle.
"""
from datetime import date, timedelta

from django.db import migrations

FIXES = [
    (1, 1, "Jour de l'an"),
    (5, 1, "Fête du Travail"),
    (8, 7, "Fête de l'Indépendance"),
    (8, 15, "Assomption"),
    (11, 1, "Toussaint"),
    (11, 15, "Journée nationale de la Paix"),
    (12, 25, "Noël"),
]


def paques(annee):
    """Dimanche de Pâques (algorithme de Meeus / Jones / Butcher)."""
    a, b, c = annee % 19, annee // 100, annee % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7  # noqa: E741
    m = (a + 11 * h + 22 * l) // 451
    mois = (h + l - 7 * m + 114) // 31
    jour = ((h + l - 7 * m + 114) % 31) + 1
    return date(annee, mois, jour)


def charger(apps, schema_editor):
    JourFerie = apps.get_model('localisation', 'JourFerie')
    for annee in range(2026, 2031):
        jours = [(date(annee, mois, jour), libelle) for mois, jour, libelle in FIXES]
        dimanche = paques(annee)
        jours += [
            (dimanche + timedelta(days=1), "Lundi de Pâques"),
            (dimanche + timedelta(days=39), "Ascension"),
            (dimanche + timedelta(days=50), "Lundi de Pentecôte"),
        ]
        for jour, libelle in jours:
            JourFerie.objects.get_or_create(date=jour, defaults={'libelle': libelle})


class Migration(migrations.Migration):

    dependencies = [
        ('localisation', '0003_jours_feries'),
    ]

    operations = [
        migrations.RunPython(charger, migrations.RunPython.noop),
    ]
