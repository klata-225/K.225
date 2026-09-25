"""
Commissariats du district d'Abidjan (1er au 42e arrondissement, Anyama, Bingerville).

Sources : OpenStreetMap (© contributeurs OpenStreetMap, ODbL), annuaire.gouv.ci,
presse (Fraternité Matin, Abidjan.net, Koaci, L'Infodrome). Détail par poste dans
commissariat/data/commissariats_abidjan.json (champs sources et remarque).
Les postes de démonstration POL-xx du frontend sont retirés.
"""
import json
from decimal import Decimal
from pathlib import Path

from django.db import migrations, models

DONNEES = Path(__file__).resolve().parent.parent / 'data' / 'commissariats_abidjan.json'


def charger(apps, schema_editor):
    Commissariat = apps.get_model('commissariat', 'Commissariat')
    Ville = apps.get_model('localisation', 'Ville')
    Commune = apps.get_model('localisation', 'Commune')

    abidjan = Ville.objects.get(nom='Abidjan')
    communes = {c.nom: c for c in Commune.objects.filter(ville=abidjan)}

    for poste in json.loads(DONNEES.read_text(encoding='utf-8')):
        Commissariat.objects.update_or_create(
            code=poste['code'],
            defaults={
                'nom': poste['nom'],
                'numero_arrondissement': poste['numero_arrondissement'],
                'ville': abidjan,
                'commune': communes[poste['commune']],
                'quartier': poste['quartier'],
                'adresse': poste['adresse'],
                'telephone': poste['telephone'],
                'latitude': Decimal(str(poste['latitude'])) if poste['latitude'] is not None else None,
                'longitude': Decimal(str(poste['longitude'])) if poste['longitude'] is not None else None,
                'source_position': poste['source_position'],
                'position_verifiee': poste['position_verifiee'],
                'ouvert': True,
                'ouvert_weekend': False,
            },
        )

    # Postes fictifs de la maquette : supprimés, ou désactivés s'ils sont déjà utilisés
    for ancien in Commissariat.objects.filter(code__startswith='POL-'):
        utilise = ancien.agents.exists() or ancien.depots.exists() or ancien.rendez_vous.exists()
        if utilise:
            ancien.active = False
            ancien.ouvert = False
            ancien.save(update_fields=['active', 'ouvert'])
        else:
            ancien.delete()


class Migration(migrations.Migration):

    dependencies = [
        ('commissariat', '0003_localisation_des_postes'),
        ('transaction', '0007_remise_au_commissariat'),
    ]

    operations = [
        migrations.AddField(
            model_name='commissariat',
            name='position_verifiee',
            field=models.BooleanField(default=False, verbose_name='Position vérifiée'),
        ),
        migrations.RunPython(charger, migrations.RunPython.noop),
    ]
