# KLATA — Guide technique de déploiement

Pour l'équipe qui installe le serveur. La liste de ce qu'il faut faire avant et pendant la production est dans
[PRODUCTION.md](PRODUCTION.md).

---

## 1. Le serveur

Un seul **VPS Linux** suffit au lancement : site React, API Django, PostgreSQL et Redis sur la même machine.

| | Minimum (pilote) | Confortable |
|---|---|---|
| Processeur | 2 vCPU | 4 vCPU |
| Mémoire | 4 Go | 8 Go |
| Disque | 80 Go SSD | 160 Go SSD |
| Système | Ubuntu Server 24.04 LTS | idem |

Estimations, sans test de charge. Mémoire : PostgreSQL ≈ 1 Go, Redis ≈ 100 Mo, chaque processus gunicorn
≈ 150 Mo (3 à 5), la tâche de fond ≈ 150 Mo. Un disque plein bloque tout : surveiller l'espace.

Domaine conseillé : site et API sur le même domaine (`https://klata.ci` et `https://klata.ci/api/v1/`). Le
frontend appelle `/api/v1` par défaut : pas de CORS à régler. Certificat Let's Encrypt (`certbot`), renouvellement
automatique vérifié (`certbot renew --dry-run`).

## 2. Logiciels

| Logiciel | Version | Rôle |
|---|---|---|
| nginx | Ubuntu | Sert le site React et les fichiers statiques, relaie l'API |
| Python | 3.13 (comme la CI), 3.12 minimum | Backend |
| gunicorn | 27.0.1 (dans `requirements.txt`) | Fait tourner Django (**jamais** `runserver` en production) |
| PostgreSQL | 16 ou plus | Base de données (pilote `psycopg` 3.3.6, dans `requirements.txt`) |
| Redis | 7 ou plus | Limites de débit partagées |
| Node.js | 22 | Seulement pour construire le site (`npm run build`), sur le PC ou en CI |

Tout le backend s'installe avec `requirements.txt`, gunicorn et psycopg compris ; Sentry est facultatif :

```bash
pip install -r requirements.txt sentry-sdk==2.38.0
```

## 3. Les services permanents

Chacun en service **systemd**, `Restart=always`, sous un compte dédié `klata` (`User=klata`, `UMask=0027`).

1. **nginx**
2. **gunicorn** : `gunicorn klata.wsgi --workers 4 --timeout 60 --bind unix:/run/klata/gunicorn.sock`
   - `--timeout 60` : un appel à Jèko peut prendre 15 s.
   - Pas de `--access-logfile` : le journal contiendrait les liens signés des photos.
3. **`python manage.py lancer_taches`** — un seul exemplaire. Il envoie **tous les SMS** (codes de retrait,
   notifications), relit les paiements Jèko en attente, applique les délais, clôt les pertes sans suite, purge
   les données et rapproche les paiements. **S'il s'arrête, plus aucun SMS ne part.**
4. **PostgreSQL** et **Redis**.

## 4. nginx

```nginx
server {
    server_name klata.ci;
    # Photos jusqu'à 5 Mo, recto + verso dans la même requête : sinon erreur 413
    client_max_body_size 12m;

    root /srv/klata/site;                       # contenu de frontend/dist

    # Toute adresse du site renvoie index.html (sinon 404 en rechargeant /espace, /commissariat…)
    location / { try_files $uri /index.html; }

    location /assets/ { expires 1y; add_header Cache-Control "public, immutable"; }
    # Jamais en cache : sinon les téléphones gardent l'ancienne version
    location = /index.html { add_header Cache-Control "no-cache"; }
    location = /sw.js      { add_header Cache-Control "no-cache"; }

    # API et back-office (remplacer gestion-xxxx par ADMIN_URL)
    location ~ ^/(api|gestion-xxxx)/ {
        proxy_pass http://unix:/run/klata/gunicorn.sock;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    location /static/ { alias /srv/klata/backend/staticfiles/; expires 30d; }   # collectstatic

    # Liens signés des photos : vérifiés par Django, pas de journal (un jeton vaut une autorisation)
    location /api/v1/fichiers/ {
        access_log off;
        proxy_pass http://unix:/run/klata/gunicorn.sock;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Servi seulement après un X-Accel-Redirect de Django, jamais directement
    location /fichiers-prives/ {
        internal;
        alias /srv/klata/fichiers/;              # = MEDIA_ROOT, avec la barre finale
        add_header X-Content-Type-Options nosniff always;
        add_header Referrer-Policy no-referrer always;
    }
    # Aucun « location /media/ » : les fichiers envoyés ne sont jamais publiés.
}
```

Avec un seul nginx devant gunicorn : `NUM_PROXIES=1`.

**En-têtes de sécurité du site** (sur `index.html`) : le build pose une CSP en balise meta (`vite.config.ts`).
La poser aussi en en-tête HTTP, avec `frame-ancestors` (ignoré en meta) :

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://api.dicebear.com; connect-src 'self'; media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Strict-Transport-Security: max-age=31536000
```

## 5. Variables d'environnement

Toutes sont décrites dans `backend/.env.example`. Django **refuse de démarrer** (`DEBUG=False`) s'il manque l'une
de celles-ci :

| Variable | Valeur |
|---|---|
| `DEBUG` | `False` |
| `SECRET_KEY` | longue valeur aléatoire |
| `ALLOWED_HOSTS` | `klata.ci` |
| `SITE_URL` | `https://klata.ci` |
| `DB_ENGINE` + `DB_*` | `postgresql` et ses accès |
| `REDIS_URL` | `redis://127.0.0.1:6379/0` |
| `CHIFFREMENT_CLES` | clé Fernet — **à sauvegarder hors du serveur** : la perdre rend les numéros de pièce illisibles |
| `PAIEMENT_MODE` + `JEKO_*` | `jeko` et les 4 clés du cockpit Jèko |
| `SMS_BACKEND` + `AFRICASTALKING_*` | `africastalking` et ses accès |
| `NUM_PROXIES` | `1` |
| `ADMIN_URL` | chemin propre, pas `admin/` |
| `MEDIA_ROOT` | `/srv/klata/fichiers` |

Recommandées : `FICHIERS_X_ACCEL_PREFIX=/fichiers-prives/`, `LOG_FORMAT=json`, `SENTRY_DSN`.

À **retirer** s'ils traînent : `PACK_PRIX`, `PACK_PART_POLICE`, `PACK_COMMISSION_KLATA` (ancienne règle des packs,
Django refuse de démarrer avec) et `DEPOT_DUREE_MAX_JOURS` (supprimée, ignorée).

Frontend : construire **sans** `VITE_PAIEMENT_SIMULE`, sinon les paiements seraient simulés.

## 6. Fichiers sensibles (pièces d'identité, photos)

Tous les fichiers envoyés sont sensibles : pièces d'identité, photos des pièces trouvées, photos de dépôt, aperçus
floutés.

- Ils sont écrits dans `MEDIA_ROOT`, un dossier **qu'aucun serveur web ne publie**. Il n'y a pas de `/media/`.
- L'API ne renvoie que des **liens signés de courte durée** (`/api/v1/fichiers/<jeton>/`, 600 s par défaut,
  `FICHIERS_LIEN_DUREE_SECONDES`), et seulement pour un fichier que la personne a le droit de voir.
- Le lien ne demande pas de connexion (une balise `<img>` n'envoie pas l'en-tête `Authorization`) : le jeton tient
  lieu d'autorisation. Jeton faux, expiré ou fichier absent : toujours 404.
- Django vérifie le jeton puis répond `X-Accel-Redirect: /fichiers-prives/<chemin>` ; nginx envoie le fichier.

Code : `backend/base/fichiers.py` et `backend/api/fichiers.py`.

**Droits Unix** : gunicorn et `lancer_taches` sous le compte `klata`, nginx sous `www-data`.

```bash
sudo install -d -o klata -g www-data -m 0750 /srv/klata
sudo install -d -o klata -g www-data -m 2750 /srv/klata/fichiers   # setgid : les sous-dossiers gardent le groupe
```

Sur un serveur partagé, l'autre projet ne doit pas exécuter de code sous `www-data` (PHP-FPM…) : il pourrait lire
ces fichiers. `MEDIA_ROOT` ne doit être ni sous la racine d'un site, ni sous `STATIC_ROOT`.

**Vérifier en recette** :

```bash
curl -sI https://klata.ci/fichiers-prives/pieces_identite/x.jpg   # 404
curl -sI https://klata.ci/media/pieces_identite/x.jpg             # 404
curl -sI "<lien renvoyé par l'API>"                               # 200, puis 404 dix minutes plus tard
```

**Migrer des photos existantes** : les déplacer de `backend/media/` vers `MEDIA_ROOT` en gardant l'arborescence,
puis `chown -R klata:www-data` et `chmod -R u=rwX,g=rX,o=`. Les chemins en base sont relatifs : rien à changer.

## 7. Première installation

Une seule fois, sur le serveur, sous le compte `klata` :

```bash
git clone <dépôt> /srv/klata/backend-src && ln -s /srv/klata/backend-src/backend /srv/klata/backend
cd /srv/klata/backend
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # puis le remplir (section 5), chmod 600 .env
python manage.py migrate        # crée les types de pièces et leurs tarifs, les villes et
                                # les 44 commissariats d'Abidjan (08h00 – 17h00 en semaine)
python manage.py createsuperuser  # identifiant = téléphone au format +225XXXXXXXXXX
python manage.py collectstatic --noinput
python manage.py check --deploy   # doit finir sans erreur
```

Puis :

1. **Services systemd** (section 3). Exemple pour la tâche de fond, `/etc/systemd/system/klata-taches.service` :

   ```ini
   [Service]
   User=klata
   UMask=0027
   WorkingDirectory=/srv/klata/backend
   ExecStart=/srv/klata/backend/.venv/bin/python manage.py lancer_taches
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```

   Même modèle pour `klata-gunicorn` (commande de la section 3), puis
   `sudo systemctl enable --now klata-gunicorn klata-taches`.
2. **Site** : `npm ci && npm run build` dans `frontend/`, puis copier `dist/` dans `/srv/klata/site/`.
3. **Back-office** (`https://klata.ci/<ADMIN_URL>/`) : décocher « Accepte les dépôts » pour les postes
   **non partenaires** — à l'installation, les 44 postes acceptent les dépôts.
4. **Vérifications** de la section 6 (`curl`), puis `GET /api/v1/sante/` doit répondre 200.

## 8. Sauvegardes

- Chaque nuit : `pg_dump` + copie de `MEDIA_ROOT`, **chiffrées**, envoyées **hors du serveur**. Garder 14 jours.
- La clé `CHIFFREMENT_CLES` et le `.env` sont gardés à part, en lieu sûr.
- Tester une restauration avant l'ouverture, puis chaque mois.

## 9. Mettre à jour le site

```bash
# Backend (sauvegarder la base juste avant)
cd /srv/klata/backend && git pull
source .venv/bin/activate && pip install -r requirements.txt
python manage.py migrate
python manage.py collectstatic --noinput
python manage.py check --deploy
python manage.py verifier_journal       # le journal du guichet doit être intègre
sudo systemctl restart klata-gunicorn klata-taches

# Frontend (construit sur le PC ou en CI, puis copié)
npm ci && npm run build                     # dans frontend/
rsync -a --delete dist/ serveur:/srv/klata/site/
```

Aux heures creuses.

## Les pannes les plus probables

| Si… | Alors les utilisateurs… |
|---|---|
| `lancer_taches` est arrêté | ne reçoivent plus de SMS (codes de retrait, alertes) |
| crédit Africa's Talking épuisé | plus de codes de connexion |
| Redis est arrêté | reçoivent des erreurs sur l'API |
| `try_files … /index.html` manque | voient une 404 en rechargeant une page |
| `client_max_body_size` trop petit | ne peuvent pas envoyer leurs photos (413) |
| `index.html` ou `sw.js` en cache | gardent l'ancienne version après une mise à jour |
| certificat HTTPS expiré | ne peuvent plus ouvrir le site |
| disque plein | ne peuvent plus rien enregistrer |
| un poste sans agent formé « Accepte les dépôts » | se déplacent pour rien, la pièce n'est pas enregistrée |
| `verifier_journal` signale « Journal altéré » | (rien de visible) : quelqu'un a modifié le journal du guichet en base, enquêter |
