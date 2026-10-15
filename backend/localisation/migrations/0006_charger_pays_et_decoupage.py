"""
Pays (ISO 3166-1) et découpage administratif de la Côte d'Ivoire
(14 districts, 31 régions, 111 départements, 509 sous-préfectures et les
10 communes d'Abidjan), puis rattachement des villes et des communes déjà
connues.

Sources (fichiers dans localisation/data/, voir leur clé « source ») :
- pays.json : codes ISO 3166-1 (Debian iso-codes), noms français ;
- decoupage_ci.json : OpenStreetMap, import des décrets de découpage,
  © contributeurs OpenStreetMap, licence ODbL ; recoupé avec Wikipédia.
  Les corrections faites sur les données OSM sont listées dans « anomalies ».
"""
import json
from difflib import SequenceMatcher
from pathlib import Path

from django.db import migrations
from django.utils.text import slugify

DONNEES = Path(__file__).resolve().parent.parent / 'data'


def cle_region(nom):
    """« Mé » et « La Mé », « N’zi » et « N'Zi » désignent la même région."""
    cle = slugify(nom or '')
    return cle[3:] if cle.startswith('la-') else cle


def departement_de_la_ville(ville, departements_par_nom, sous_prefectures_par_nom):
    """
    Le département dont la ville porte le nom (chef-lieu), sinon celui de la
    sous-préfecture du même nom, sinon un nom presque identique (une lettre
    d'écart) dans la même région. La région ou le district déjà connus de la
    ville départagent les homonymes ; en cas de doute, rien n'est rattaché.
    """
    def compatible(departement):
        meme_region = (bool(ville.region) and departement.region is not None
                       and cle_region(departement.region.nom) == cle_region(ville.region))
        meme_district = bool(ville.district) and slugify(departement.district.nom) == slugify(ville.district)
        return meme_region or meme_district or not (ville.region or ville.district)

    def unique(departements):
        departements = {d.pk: d for d in departements}
        return next(iter(departements.values())) if len(departements) == 1 else None

    cle = slugify(ville.nom)
    trouve = unique(d for d in departements_par_nom.get(cle, []) if compatible(d))
    trouve = trouve or unique(sp.departement for sp in sous_prefectures_par_nom.get(cle, [])
                              if compatible(sp.departement))
    if trouve is None and ville.region:
        proches = [
            sp.departement for nom, liste in sous_prefectures_par_nom.items()
            if SequenceMatcher(None, nom, cle).ratio() >= 0.93 for sp in liste
            if sp.departement.region is not None
            and cle_region(sp.departement.region.nom) == cle_region(ville.region)
        ]
        trouve = unique(proches)
    return trouve


def charger(apps, schema_editor):
    Pays = apps.get_model('localisation', 'Pays')
    District = apps.get_model('localisation', 'District')
    Region = apps.get_model('localisation', 'Region')
    Departement = apps.get_model('localisation', 'Departement')
    SousPrefecture = apps.get_model('localisation', 'SousPrefecture')
    Ville = apps.get_model('localisation', 'Ville')
    Commune = apps.get_model('localisation', 'Commune')

    for p in json.loads((DONNEES / 'pays.json').read_text(encoding='utf-8'))['pays']:
        Pays.objects.update_or_create(code=p['code'], defaults={'code_alpha3': p['code_alpha3'], 'nom': p['nom']})

    decoupage = json.loads((DONNEES / 'decoupage_ci.json').read_text(encoding='utf-8'))
    districts = {}
    for d in decoupage['districts']:
        districts[d['nom']], _ = District.objects.update_or_create(
            nom=d['nom'], defaults={'autonome': d['autonome'], 'code_iso': d['code_iso'], 'osm_id': d['osm_id']},
        )
    regions = {}
    for r in decoupage['regions']:
        regions[r['nom']], _ = Region.objects.update_or_create(
            nom=r['nom'], defaults={'district': districts[r['district']], 'osm_id': r['osm_id']},
        )
    departements = {}
    for d in decoupage['departements']:
        departements[d['nom']], _ = Departement.objects.update_or_create(
            nom=d['nom'],
            defaults={
                'district': districts[d['district']],
                'region': regions[d['region']] if d['region'] else None,
                'osm_id': d['osm_id'],
            },
        )
    for s in decoupage['sous_prefectures']:
        SousPrefecture.objects.update_or_create(
            departement=departements[s['departement']], nom=s['nom'],
            defaults={'type': s['type'], 'nom_recherche': slugify(s['nom']), 'osm_id': s['osm_id']},
        )

    # Rattachement des villes (rapprochement des noms sans accents ni casse)
    departements_par_nom, sous_prefectures_par_nom = {}, {}
    for d in Departement.objects.select_related('region', 'district'):
        departements_par_nom.setdefault(slugify(d.nom), []).append(d)
    for sp in SousPrefecture.objects.select_related('departement__region', 'departement__district'):
        sous_prefectures_par_nom.setdefault(sp.nom_recherche, []).append(sp)
    for ville in Ville.objects.all():
        departement = departement_de_la_ville(ville, departements_par_nom, sous_prefectures_par_nom)
        if departement is not None:
            ville.departement = departement
            ville.save(update_fields=['departement'])

    # Les communes d'Abidjan appartiennent au district autonome
    for commune in Commune.objects.all():
        commune.nom_recherche = slugify(commune.nom)
        if commune.ville.nom == 'Abidjan':
            commune.district = districts['Abidjan']
        commune.save(update_fields=['nom_recherche', 'district'])


def decharger(apps, schema_editor):
    apps.get_model('localisation', 'Ville').objects.update(departement=None)
    apps.get_model('localisation', 'Commune').objects.update(district=None, nom_recherche='')
    for modele in ('SousPrefecture', 'Departement', 'Region', 'District', 'Pays'):
        apps.get_model('localisation', modele).objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('localisation', '0005_decoupage_administratif'),
    ]

    operations = [
        migrations.RunPython(charger, decharger),
    ]
