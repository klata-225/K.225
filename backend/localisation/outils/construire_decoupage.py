"""
Construit backend/localisation/data/decoupage_ci.json à partir :
- de l'import OpenStreetMap des décrets (relations « District de », « Région de »,
  « Département de », « Sous Préfecture de », reliées par leurs membres) ;
- recoupé avec les pages Wikipédia « Départements de la Côte d'Ivoire » (111)
  et « Sous-préfectures de la Côte d'Ivoire » (recensement 2014, 108 départements).

Usage : python -I construire_decoupage.py <dossier osm> <fichier sortie>
"""
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

dossier = Path(sys.argv[1])
sortie = Path(sys.argv[2])


def cle(nom):
    nom = unicodedata.normalize('NFKD', nom).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', nom)


def propre(nom):
    nom = nom.replace('’', "'").replace('`', "'")
    return re.sub(r'\s+', ' ', nom).strip()


# ---------------------------------------------------------------- OSM
rel = {e['id']: e for e in json.loads((dossier / 'levels.json').read_text(encoding='utf-8'))['elements']}
for niveau in '4567':
    for e in json.loads((dossier / f'geom{niveau}.json').read_text(encoding='utf-8'))['elements']:
        rel[e['id']] = e
for e in json.loads((dossier / 'parents.json').read_text(encoding='utf-8'))['elements']:
    rel.setdefault(e['id'], e)
    if e.get('members'):
        rel[e['id']] = {**rel[e['id']], 'members': e['members']}


def enfants(e):
    return [m['ref'] for m in e.get('members', []) if m['type'] == 'relation']


# Noms des districts et régions : ceux déjà utilisés par les villes (OSM, wikidata),
# qui suivent la graphie officielle ; « La Mé » et « N'Zi » sont les noms des décrets.
DISTRICTS = ['Abidjan', 'Bas-Sassandra', 'Comoé', 'Denguélé', 'Gôh-Djiboua', 'Lacs', 'Lagunes', 'Montagnes',
             'Sassandra-Marahoué', 'Savanes', 'Vallée du Bandama', 'Woroba', 'Yamoussoukro', 'Zanzan']
REGIONS = ['Agnéby-Tiassa', 'Bafing', 'Bagoué', 'Bounkani', 'Bélier', 'Béré', 'Cavally', 'Folon', 'Gbêkê', 'Gbôklé',
           'Gontougo', 'Grands-Ponts', 'Guémon', 'Gôh', 'Hambol', 'Haut-Sassandra', 'Iffou', 'Indénié-Djuablin',
           'Kabadougou', 'Lôh-Djiboua', 'Marahoué', 'Moronou', 'La Mé', 'Nawa', "N'Zi", 'Poro', 'San-Pédro',
           'Sud-Comoé', 'Tchologo', 'Tonkpi', 'Worodougou']
CODES_ISO = {'Abidjan': 'CI-AB', 'Bas-Sassandra': 'CI-BS', 'Comoé': 'CI-CM', 'Denguélé': 'CI-DN',
             'Gôh-Djiboua': 'CI-GD', 'Lacs': 'CI-LC', 'Lagunes': 'CI-LG', 'Montagnes': 'CI-MG',
             'Sassandra-Marahoué': 'CI-SM', 'Savanes': 'CI-SV', 'Vallée du Bandama': 'CI-VB', 'Woroba': 'CI-WR',
             'Yamoussoukro': 'CI-YM', 'Zanzan': 'CI-ZZ'}
CLES_DISTRICTS = {cle(n): n for n in DISTRICTS}
CLES_REGIONS = {cle(n): n for n in REGIONS}
CLES_REGIONS.update({cle('Gbéké'): 'Gbêkê', cle('Gbôkle'): 'Gbôklé', cle('Gontougou'): 'Gontougo',
                     cle('Sud-Comoë'): 'Sud-Comoé', cle('Belier'): 'Bélier'})


def sans_prefixe(nom, *prefixes):
    for p in prefixes:
        if nom.lower().startswith(p.lower()):
            return nom[len(p):]
    return nom


# ---------------------------------------------------------------- Wikipédia
dep_wiki = re.findall(r"\[\[[^|\]]+\|'''([^']+)'''\]\]|'''\[\[[^|\]]+\|([^\]]+)\]\]'''",
                      (dossier / 'dep.txt').read_text(encoding='utf-8'))
DEPARTEMENTS_WIKI = [propre(a or b) for a, b in dep_wiki]
CLES_DEP_WIKI = {cle(n): n for n in DEPARTEMENTS_WIKI}

sp_wiki = defaultdict(list)  # clé département -> [noms]
dep_courant = None
for ligne in (dossier / 'sp.txt').read_text(encoding='utf-8').splitlines():
    m2 = re.match(r'\*\*\s*(.+?)\s*\(', ligne)
    m1 = re.match(r'\*\s*(?:\[\[[^|\]]+\|)?([^\]\(]+?)(?:\]\])?\s*\(?\{\{', ligne)
    if m2:
        sp_wiki[dep_courant].append(propre(m2.group(1)))
    elif m1 and not ligne.startswith('**'):
        nom = propre(m1.group(1))
        if cle(nom) in CLES_DEP_WIKI or nom.startswith('Abidjan'):
            dep_courant = 'abidjan' if nom.startswith('Abidjan') else cle(nom)
        else:  # coquille de la page : sous-préfecture notée avec une seule étoile
            sp_wiki[dep_courant].append(nom)

# ---------------------------------------------------------------- arbre
districts, regions, departements, sous_prefectures = [], [], [], []
anomalies = []
racines = [e for e in rel.values() if e['tags'].get('admin_level') == '4'
           and e['tags'].get('name', '').startswith('District de')]


def ajouter_departement(dep_id, district, region):
    dep = rel[dep_id]
    nom_osm = propre(sans_prefixe(dep['tags'].get('name', ''), 'Département de ', "Département d'"))
    if not nom_osm and dep_id == 19663533:
        nom_osm = 'Bouna'  # relation de l'import sans étiquettes, rattachée à la région du Bounkani
        anomalies.append("OSM relation/19663533 (Département de Bouna) sans étiquettes : nommée d'après Wikipédia.")
    nom = CLES_DEP_WIKI.get(cle(nom_osm))
    if nom is None:
        anomalies.append(f"Département OSM absent de Wikipédia : {nom_osm}")
        nom = nom_osm
    departements.append({'nom': nom, 'district': district, 'region': region, 'osm_id': f'relation/{dep_id}'})
    for sp_id in enfants(dep):
        ajouter_sp(sp_id, nom)


def ajouter_sp(sp_id, departement):
    sp = rel[sp_id]
    niveau = sp['tags'].get('admin_level')
    nom = propre(sans_prefixe(sp['tags']['name'], 'Sous Préfecture de ', 'Sous-Préfecture de ',
                              "Sous Préfecture d'", 'Sous-préfecture de '))
    sous_prefectures.append({
        'nom': nom, 'departement': departement,
        'type': 'commune' if niveau == '8' else 'sous_prefecture',
        'osm_id': f'relation/{sp_id}',
    })


for d in sorted(racines, key=lambda e: e['tags']['name']):
    nom_d = CLES_DISTRICTS[cle(sans_prefixe(propre(d['tags']['name']), 'District de ', 'District du '))]
    autonome = nom_d in ('Abidjan', 'Yamoussoukro')
    districts.append({'nom': nom_d, 'autonome': autonome, 'code_iso': CODES_ISO[nom_d], 'osm_id': f"relation/{d['id']}"})
    for r_id in enfants(d):
        r = rel[r_id]
        if r['tags'].get('admin_level') == '6':
            ajouter_departement(r_id, nom_d, None)
            continue
        nom_r = CLES_REGIONS[cle(sans_prefixe(propre(r['tags']['name']), 'Région de ', 'Région du '))]
        regions.append({'nom': nom_r, 'district': nom_d, 'osm_id': f'relation/{r_id}'})
        for dep_id in enfants(r):
            ajouter_departement(dep_id, nom_d, nom_r)

# Cocody : commune d'Abidjan, absente des membres du « Département de Abidjan » de l'import
if not any(s['nom'] == 'Cocody' for s in sous_prefectures):
    sous_prefectures.append({'nom': 'Cocody', 'departement': 'Abidjan', 'type': 'commune',
                             'osm_id': 'relation/3363950'})
    anomalies.append("Cocody (OSM relation/3363950) absente des membres du département d'Abidjan : ajoutée.")
# « Le Plateau » : la commune s'appelle Plateau
for s in sous_prefectures:
    if s['nom'] == 'Le Plateau':
        s['nom'] = 'Plateau'

# Corrections de rattachement, chacune justifiée (position de la limite OSM, Wikipédia)
# Le département de Gohitafla référence la sous-préfecture de Madinani (Kabadougou,
# 9,58° N) au lieu de Maminigui (7,36° N, à côté de Gohitafla), restée orpheline.
sous_prefectures = [s for s in sous_prefectures
                    if not (s['osm_id'] == 'relation/19591140' and s['departement'] == 'Gohitafla')]
anomalies.append("Gohitafla : OSM y référence Madinani (relation/19591140, région du Kabadougou) au lieu de "
                 "Maminigui (relation/19630404, orpheline, 7,36° N -5,89° E) : corrigé.")
AJOUTS = [
    ('Maminigui', 'Gohitafla', 19630404, "orpheline dans OSM ; limite voisine de Gohitafla et d'Iriéfla"),
    ('Bouko', 'Bouna', 19572919, "orpheline dans OSM ; « Bouka », département de Bouna, dans Wikipédia"),
    ('Bouna', 'Bouna', 19572915, "orpheline dans OSM ; département de Bouna dans Wikipédia"),
]
for nom, dep, rid, raison in AJOUTS:
    sous_prefectures.append({'nom': nom, 'departement': dep, 'type': 'sous_prefecture', 'osm_id': f'relation/{rid}'})
    anomalies.append(f"{nom} (relation/{rid}) rattachée à {dep} : {raison}.")
anomalies.append("Bobi-Diarabana (relation/19572988, orpheline) écartée : ancienne sous-préfecture scindée en "
                 "Bobi et Diarabana (décret n° 2012-610), toutes deux présentes sous Séguéla.")
anomalies.append("Nafana (relation/19671981, orpheline) écartée : doublon, Prikro et Kong ont chacun leur Nafana.")
DEPLACEMENTS = {
    # nom OSM : (département OSM, département retenu, raison)
    'Goulia': ('Minignan', 'Kaniasso', "Wikipédia (recensement 2014) ; sinon Kaniasso n'aurait qu'une sous-préfecture"),
    'Mahandiana-Sokourani': ('Minignan', 'Kaniasso', "Wikipédia (recensement 2014)"),
    'Gnanmangui': ('Soubré', 'Méagui', "Wikipédia (recensement 2014, « Gnamangui ») : Méagui a été détaché de Soubré"),
}
for s in sous_prefectures:
    if s['nom'] in DEPLACEMENTS and s['departement'] == DEPLACEMENTS[s['nom']][0]:
        _, dep, raison = DEPLACEMENTS[s['nom']]
        anomalies.append(f"{s['nom']} ({s['osm_id']}) : département {s['departement']} dans OSM, {dep} retenu ({raison}).")
        s['departement'] = dep
# La sous-préfecture chef-lieu prend l'orthographe de son département (« Guitri » -> « Guitry »)
noms_dep = {cle(d['nom']): d['nom'] for d in departements}
for s in sous_prefectures:
    dep = s['departement']
    if s['nom'] != dep and cle(s['nom']) != cle(dep) and s['type'] == 'sous_prefecture':
        from difflib import SequenceMatcher
        if SequenceMatcher(None, cle(s['nom']), cle(dep)).ratio() >= 0.8 and not any(
                x['nom'] == dep and x['departement'] == dep for x in sous_prefectures):
            anomalies.append(f"Sous-préfecture chef-lieu « {s['nom']} » renommée « {dep} » comme son département.")
            s['nom'] = dep

# ---------------------------------------------------------------- recoupement Wikipédia
sp_osm = defaultdict(set)
for s in sous_prefectures:
    sp_osm[cle(s['departement'])].add(cle(s['nom']))
ecarts = []
for dep, noms in sorted(sp_wiki.items(), key=lambda x: str(x[0])):
    if dep == 'abidjan':
        continue
    w = {cle(n) for n in noms}
    o = sp_osm.get(dep, set())
    if w - o:
        ecarts.append(f"Wikipédia {dep}: absentes d'OSM sous ce département {sorted(w - o)}")
for dep, noms in sp_osm.items():
    if dep in sp_wiki and noms - {cle(n) for n in sp_wiki[dep]}:
        ecarts.append(f"OSM {dep}: absentes de Wikipédia sous ce département {sorted(noms - {cle(n) for n in sp_wiki[dep]})}")

doublons = [k for k, v in Counter((s['departement'], cle(s['nom'])) for s in sous_prefectures).items() if v > 1]
print('districts', len(districts), 'regions', len(regions), 'departements', len(departements),
      'sous_prefectures', sum(s['type'] == 'sous_prefecture' for s in sous_prefectures),
      'communes', sum(s['type'] == 'commune' for s in sous_prefectures))
print('departements wikipedia', len(DEPARTEMENTS_WIKI), 'absents OSM',
      sorted(set(CLES_DEP_WIKI) - {cle(d['nom']) for d in departements}))
print('doublons', doublons)
print('--- anomalies'); print('\n'.join(anomalies))
print('--- écarts'); print('\n'.join(ecarts))

document = {
    'source': (
        "OpenStreetMap, import des décrets n° 2010-233 du 25 août 2010, n° 2011-263 du 28 septembre 2011, "
        "n° 2012-610/611/612 du 4 juillet 2012 et suivants (relations boundary=administrative : "
        "admin_level 4 district, 5 région, 6 département, 7 sous-préfecture, 8 commune d'Abidjan). "
        "© contributeurs OpenStreetMap, licence ODbL 1.0 (https://www.openstreetmap.org/copyright). "
        "Noms recoupés avec Wikipédia (« Départements de la Côte d'Ivoire », « Sous-préfectures de la "
        "Côte d'Ivoire », CC BY-SA 4.0). Extraction du 15/10/2026."
    ),
    'licence': 'ODbL-1.0',
    'anomalies': anomalies,
    'districts': sorted(districts, key=lambda x: x['nom']),
    'regions': sorted(regions, key=lambda x: x['nom']),
    'departements': sorted(departements, key=lambda x: x['nom']),
    'sous_prefectures': sorted(sous_prefectures, key=lambda x: (x['departement'], x['nom'])),
}
sortie.write_text(json.dumps(document, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
