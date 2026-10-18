# Reconstruire les données de localisation

Ces scripts ont produit `../data/decoupage_ci.json` et `../data/pays.json`. Ils ne
servent qu'à une mise à jour des données (nouveau décret, nouvelle sous-préfecture) :
l'application charge les JSON par migration, pas ces scripts.

## Découpage de la Côte d'Ivoire : `construire_decoupage.py`

```
python -I construire_decoupage.py <dossier osm> ../data/decoupage_ci.json
```

Le dossier `<osm>` contient les extraits OpenStreetMap (API Overpass, licence ODbL) :

- `levels.json` : relations `boundary=administrative` de Côte d'Ivoire, niveaux 4 à 8
  (4 district, 5 région, 6 département, 7 sous-préfecture, 8 commune) ;
- `geom4.json` à `geom7.json` : les mêmes relations avec leur géométrie, par niveau
  (sert à rattacher les relations orphelines par position) ;
- `parents.json` : relations parentes ;
- `dep.txt`, `sp.txt` : listes Wikipédia « Départements de la Côte d'Ivoire » et
  « Sous-préfectures de la Côte d'Ivoire » (CC BY-SA), pour le recoupement.

Les corrections manuelles appliquées aux données OSM sont listées, avec leur
justification, dans la clé `anomalies` du JSON produit.

## Pays : `construire_pays.py`

```
python -I construire_pays.py <dossier iso> ../data/pays.json
```

Le dossier `<iso>` contient `debian.json` (iso-codes de Debian, codes ISO 3166-1) et
`fr.json` (noms français de i18n-iso-countries). Les noms usuels corrigés à la main
sont dans le script.
