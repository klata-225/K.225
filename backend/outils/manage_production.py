"""
Lance une commande Django sur la base de PRODUCTION depuis votre ordinateur.

    python outils/manage_production.py migrate
    python outils/manage_production.py createsuperuser

Les valeurs viennent de backend/.env.production (jamais dans git) : les mêmes que
celles saisies dans Vercel, au moins DATABASE_URL, SECRET_KEY et CHIFFREMENT_CLES.
Elles priment sur backend/.env, qui reste celui du développement.
"""
import os
import subprocess
import sys
from pathlib import Path

from dotenv import dotenv_values

BACKEND = Path(__file__).resolve().parent.parent
FICHIER = BACKEND / '.env.production'


def main():
    if not FICHIER.is_file():
        sys.exit(f"Fichier introuvable : {FICHIER}")
    valeurs = {cle: valeur for cle, valeur in dotenv_values(FICHIER).items() if valeur is not None}
    if not valeurs.get('DATABASE_URL'):
        sys.exit("DATABASE_URL manque dans .env.production.")
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    environ = {**os.environ, **valeurs}
    retour = subprocess.run([sys.executable, str(BACKEND / 'manage.py'), *sys.argv[1:]], env=environ, cwd=BACKEND)
    sys.exit(retour.returncode)


if __name__ == '__main__':
    main()
