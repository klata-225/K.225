"""
Étape de construction du backend sur Vercel (backend/vercel.json, buildCommand).

En production seulement : applique les migrations à la base Neon depuis la
machine de construction Vercel, voisine de la base (Washington, iad1). Depuis un
ordinateur en Côte d'Ivoire, chaque requête met environ 0,3 s : les migrations
de données (villes, pays, découpage) y prennent des minutes et la connexion casse.

Les migrations passent par l'adresse directe (DATABASE_URL_UNPOOLED, créée par
Neon), pas par le répartiteur de connexions. Une migration qui échoue fait
échouer la construction : la version en ligne reste alors la précédente.
"""
import os
import subprocess
import sys


def main():
    if os.environ.get('VERCEL_ENV') != 'production':
        print("Construction hors production : pas de migration.")
        return
    environ = dict(os.environ)
    directe = environ.get('DATABASE_URL_UNPOOLED', '').strip()
    if directe:
        environ['DATABASE_URL'] = directe
    subprocess.run([sys.executable, 'manage.py', 'migrate', '--noinput'], env=environ, check=True)


if __name__ == '__main__':
    main()
