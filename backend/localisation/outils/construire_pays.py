"""Génère backend/localisation/data/pays.json depuis les listes ISO 3166-1 téléchargées."""
import json
import sys
from pathlib import Path

iso = Path(sys.argv[1])
sortie = Path(sys.argv[2])

fr = json.loads((iso / 'fr.json').read_text(encoding='utf-8'))['countries']
deb = {e['alpha_2']: e for e in json.loads((iso / 'debian.json').read_text(encoding='utf-8'))['3166-1']}

# Noms usuels en français (graphie de l'ISO / du Quai d'Orsay)
CORRECTIONS = {
    'AE': 'Émirats arabes unis',
    'BN': 'Brunei',
    'CF': 'République centrafricaine',
    'CI': "Côte d'Ivoire",
    'CZ': 'Tchéquie',
    'DO': 'République dominicaine',
    'FK': 'Îles Malouines (Falkland)',
    'IO': "Territoire britannique de l'océan Indien",
    'MM': 'Myanmar (Birmanie)',
    'SA': 'Arabie saoudite',
    'SZ': 'Eswatini',
    'TF': 'Terres australes et antarctiques françaises',
    'TZ': 'Tanzanie',
    'US': 'États-Unis',
    'VA': 'Saint-Siège (Vatican)',
    'VG': 'Îles Vierges britanniques',
    'VI': 'Îles Vierges des États-Unis',
}

pays = []
for alpha2, entree in deb.items():  # Debian iso-codes : la liste ISO 3166-1 stricte (249 codes, sans XK)
    nom = CORRECTIONS.get(alpha2) or fr[alpha2]
    if isinstance(nom, list):
        nom = nom[0]
    pays.append({'code': alpha2, 'code_alpha3': entree['alpha_3'], 'nom': nom})

pays.sort(key=lambda p: p['code'])
assert len(pays) == 249, len(pays)
assert len({p['code_alpha3'] for p in pays}) == 249
document = {
    'source': (
        "Codes : norme ISO 3166-1 (liste du projet Debian iso-codes, LGPL-2.1). "
        "Noms français : i18n-iso-countries 7.11.0 (MIT), revus pour la graphie usuelle."
    ),
    'nombre': len(pays),
    'pays': pays,
}
sortie.write_text(json.dumps(document, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(len(pays))
