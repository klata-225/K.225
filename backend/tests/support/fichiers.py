"""Lecture des liens signés renvoyés par l'API (base/fichiers.py)."""
from urllib.parse import urlparse

from base import fichiers

PREFIXE = '/api/v1/fichiers/'


def jeton_du_lien(url):
    chemin = urlparse(url).path
    assert chemin.startswith(PREFIXE) and chemin.endswith('/'), url
    return chemin[len(PREFIXE):-1]


def fichier_du_lien(url):
    """Nom, dans le stockage, du fichier que désigne un lien signé encore valide (None sinon)."""
    lu = fichiers.lire(jeton_du_lien(url))
    return lu[0] if lu else None
