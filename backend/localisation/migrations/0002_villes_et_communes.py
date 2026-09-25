"""
Villes de Côte d'Ivoire et communes du district d'Abidjan.

Source : OpenStreetMap (place=city|town, limites administratives),
© contributeurs OpenStreetMap, licence ODbL. Fichiers : localisation/data/.
"""
import json
from decimal import Decimal
from pathlib import Path

from django.db import migrations
from django.utils.text import slugify

DONNEES = Path(__file__).resolve().parent.parent / 'data'
# V1 : KLATA ne fonctionne qu'à Abidjan
VILLES_DISPONIBLES = {'Abidjan'}


def charger(apps, schema_editor):
    Ville = apps.get_model('localisation', 'Ville')
    Commune = apps.get_model('localisation', 'Commune')

    villes = json.loads((DONNEES / 'villes_ci.json').read_text(encoding='utf-8'))
    for v in villes:
        Ville.objects.update_or_create(
            nom=v['nom'],
            defaults={
                'slug': slugify(v['nom']),
                'district': v.get('district') or '',
                'region': v.get('region') or '',
                'latitude': Decimal(str(v['latitude'])),
                'longitude': Decimal(str(v['longitude'])),
                'population': v.get('population'),
                'osm_id': v.get('osm_id') or '',
                'service_disponible': v['nom'] in VILLES_DISPONIBLES,
            },
        )

    abidjan = Ville.objects.get(nom='Abidjan')
    communes = json.loads((DONNEES / 'communes_abidjan.json').read_text(encoding='utf-8'))
    for c in communes:
        Commune.objects.update_or_create(
            ville=abidjan,
            nom=c['nom'],
            defaults={
                'latitude': Decimal(str(c['latitude'])),
                'longitude': Decimal(str(c['longitude'])),
                'osm_id': c.get('osm_id') or '',
            },
        )


class Migration(migrations.Migration):

    dependencies = [
        ('localisation', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(charger, migrations.RunPython.noop),
    ]
