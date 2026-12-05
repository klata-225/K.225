# KLATA — Quel serveur, et quoi installer pour une production qui tient

Ce document dit **ce qu'il faut louer** et **ce qui doit tourner** pour que le site ne tombe pas devant
les utilisateurs. Le détail des fichiers sensibles (pièces d'identité, photos, bloc nginx) est dans
[DEPLOIEMENT.md](DEPLOIEMENT.md) ; la liste des réglages métier à faire avant l'ouverture est dans
[A_FAIRE_AVANT_PRODUCTION.md](A_FAIRE_AVANT_PRODUCTION.md).

---

## 1. Le serveur à louer

Un seul **VPS Linux** suffit au lancement : le site React, l'API Django, PostgreSQL et Redis tiennent
sur la même machine.

| | Minimum (lancement, pilote) | Confortable (montée en charge) |
|---|---|---|
| Processeur | 2 vCPU | 4 vCPU |
| Mémoire | 4 Go | 8 Go |
| Disque | 80 Go SSD | 160 Go SSD |
| Système | Ubuntu Server 24.04 LTS | idem |
| Réseau | IPv4 fixe, trafic illimité ou ≥ 2 To/mois | idem |
| Sauvegardes | instantanés du fournisseur (snapshots) **et** copie hors du serveur | idem |

Pourquoi ces chiffres (estimations, aucun test de charge n'a encore été fait) :

- **Mémoire** : PostgreSQL ≈ 1 Go, Redis ≈ 100 Mo, chaque processus gunicorn ≈ 150 Mo (on en lance 3 à 5),
  la tâche de fond ≈ 150 Mo, plus le système. Moins de 4 Go = risque que Linux tue un processus aux heures
  de pointe.
- **Disque** : les photos sont réduites à l'envoi (5 Mo maximum, réencodées sans EXIF), soit quelques
  centaines de Ko chacune. Compter ≈ 1 à 2 Go pour 5 000 dossiers, plus la base, les journaux et les
  sauvegardes locales. **Un disque plein bloque tout** (base, envois de photos) : surveiller l'espace.
- **Où** : un fournisseur avec un centre de données proche (Afrique de l'Ouest, ou Europe à défaut)
  pour des pages rapides sur les réseaux mobiles ivoiriens.

Plus tard, quand le trafic grossit : sortir PostgreSQL sur une base managée, puis ajouter un second
serveur d'API derrière un équilibreur. Le code y est prêt (Redis partagé, `NUM_PROXIES`).

---

## 2. Les noms de domaine et le HTTPS

- Un domaine, par exemple `klata.ci`. **Le plus simple** : site et API sur le même domaine
  (`https://klata.ci` pour le site, `https://klata.ci/api/v1/` pour l'API). Le frontend appelle déjà
  `/api/v1` par défaut : aucun réglage CORS à faire.
- Certificat HTTPS gratuit Let's Encrypt (`certbot`), **renouvellement automatique vérifié**
  (`certbot renew --dry-run`). Un certificat expiré = site inaccessible pour tout le monde.
- HTTPS est obligatoire : Jèko refuse de renvoyer le payeur vers une adresse non HTTPS, et Django refuse de
  démarrer en production si `SITE_URL` ne commence pas par `https://`.

---

## 3. Ce qui doit être installé

| Logiciel | Version | Rôle |
|---|---|---|
| nginx | celle d'Ubuntu | Reçoit les visiteurs, sert le site React et les fichiers statiques, relaie l'API |
| Python | **3.13** (comme la CI) ; 3.12 minimum pour Django 6 | Backend |
| gunicorn | dernière | Fait tourner Django en production (**jamais** `runserver`) |
| PostgreSQL | 16 ou plus | Base de données (**pas** SQLite en production) |
| Redis | 7 ou plus | Limites de débit partagées (anti-abus OTP, recherche…) |
| Node.js | 22 | **Seulement pour construire** le site (`npm run build`) ; peut se faire sur votre PC ou en CI |
| certbot | — | Certificats HTTPS |

**Attention, manquant dans `backend/requirements.txt`** : `gunicorn` et `psycopg[binary]` n'y sont pas
(PostgreSQL y est seulement en commentaire). Les installer sur le serveur, ou les ajouter au fichier :

```bash
pip install -r requirements.txt gunicorn "psycopg[binary]==3.2.10" sentry-sdk==2.38.0
```

---

## 4. Les 4 services qui doivent tourner en permanence

Chacun en service **systemd** avec `Restart=always`, sous un compte dédié `klata` (voir DEPLOIEMENT.md).

1. **nginx**
2. **gunicorn** (l'API) : par exemple
   `gunicorn klata.wsgi --workers 4 --timeout 60 --bind unix:/run/klata/gunicorn.sock`
   - `--timeout 60` : les appels à Jèko peuvent prendre jusqu'à 15 s ; avec le délai par défaut (30 s) et
     un réseau lent, des paiements seraient coupés.
   - Pas de `--access-logfile` (les journaux contiendraient des liens de photos).
3. **`python manage.py lancer_taches`** — **le plus oublié, et le plus grave** : c'est lui qui
   **envoie les SMS** (codes de connexion compris), relit les paiements Jèko restés en attente, applique
   les délais de dépôt et purge les données. **S'il s'arrête, plus personne ne reçoit de code SMS et
   personne ne peut se connecter.** Un seul exemplaire, jamais deux.
4. **PostgreSQL** et **Redis** (services fournis par Ubuntu).

---

## 5. Réglages nginx qui évitent les plantages côté utilisateur

```nginx
server {
    server_name klata.ci;
    # Photos jusqu'à 5 Mo, recto + verso dans la même requête : sinon erreur 413
    client_max_body_size 12m;

    # Site React (contenu de frontend/dist)
    root /srv/klata/site;

    # Toute adresse du site (/compte, /declarer…) renvoie index.html :
    # sans cette ligne, recharger une page donne une erreur 404
    location / {
        try_files $uri /index.html;
    }

    # Fichiers versionnés par Vite : cache long
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Jamais en cache : sinon les téléphones gardent une ancienne version du site
    location = /index.html { add_header Cache-Control "no-cache"; }
    location = /sw.js      { add_header Cache-Control "no-cache"; }

    # API et back-office (ADMIN_URL) vers gunicorn
    location ~ ^/(api|gestion-xxxx)/ {
        proxy_pass http://unix:/run/klata/gunicorn.sock;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # Styles et scripts du back-office (python manage.py collectstatic)
    location /static/ { alias /srv/klata/backend/staticfiles/; expires 30d; }

    # + les blocs /api/v1/fichiers/ et /fichiers-prives/ de DEPLOIEMENT.md
}
```

Remplacer `gestion-xxxx` par la valeur de `ADMIN_URL`. Avec un seul nginx devant gunicorn :
`NUM_PROXIES=1`.

---

## 6. Variables d'environnement de production

Django **refuse de démarrer** (`DEBUG=False`) s'il manque l'une de celles-ci — c'est voulu :

| Variable | Valeur |
|---|---|
| `DEBUG` | `False` |
| `SECRET_KEY` | longue valeur aléatoire, unique |
| `ALLOWED_HOSTS` | `klata.ci` |
| `SITE_URL` | `https://klata.ci` |
| `DB_ENGINE` + `DB_*` | `postgresql` et les accès à la base |
| `REDIS_URL` | `redis://127.0.0.1:6379/0` |
| `CHIFFREMENT_CLES` | clé Fernet (**à sauvegarder hors du serveur** : la perdre = numéros de pièces illisibles) |
| `PAIEMENT_MODE` + `JEKO_*` | `jeko` et les 4 clés du cockpit Jèko |
| `SMS_BACKEND` + `AFRICASTALKING_*` | `africastalking` et ses accès |
| `NUM_PROXIES` | `1` |
| `ADMIN_URL` | chemin propre, pas `admin/` |
| `MEDIA_ROOT` | `/srv/klata/fichiers` |

Recommandées : `FICHIERS_X_ACCEL_PREFIX=/fichiers-prives/`, `LOG_FORMAT=json`, `SENTRY_DSN`.

**À retirer** du serveur s'ils y sont encore : `PACK_PRIX`, `PACK_PART_POLICE`, `PACK_COMMISSION_KLATA`
(ancienne règle des packs : Django refuse de démarrer avec).

Frontend : construire **sans** `VITE_PAIEMENT_SIMULE` (sinon les paiements seraient simulés en production).

---

## 7. Comptes externes à ne pas laisser tomber

- **Jèko** : webhook déclaré sur `https://klata.ci/api/v1/transaction/webhook/jeko/`. Jèko n'a pas de mode
  test : le premier essai en production débite vraiment.
- **Africa's Talking** : **crédit SMS suffisant**, avec une alerte de solde. Crédit épuisé = plus de codes
  de connexion. Nom d'expéditeur (`SENDER_ID`) validé à l'avance (délai de plusieurs jours).
- **Nom de domaine** : renouvellement automatique activé.

---

## 8. Surveillance : savoir avant les utilisateurs

- **`GET /api/v1/sante/`** : répond 503 si la tâche de fond ne tourne plus depuis 10 minutes. Le brancher
  sur un service gratuit de surveillance (UptimeRobot, Better Stack…) avec alerte SMS ou WhatsApp.
- **Sentry** (`SENTRY_DSN`) : chaque erreur 500 arrive par e-mail avec son détail.
- **Espace disque** et **mémoire** : alerte à 80 %.
- **Rotation des journaux** (`journald` ou `logrotate`) pour qu'ils ne remplissent pas le disque.

---

## 9. Sauvegardes

- **Chaque nuit** : `pg_dump` de la base + copie de `MEDIA_ROOT`, **chiffrées**, envoyées **hors du serveur**
  (autre fournisseur ou stockage distant). Garder au moins 14 jours.
- La clé `CHIFFREMENT_CLES` et le `.env` sont conservés à part, en lieu sûr.
- **Tester une restauration** avant l'ouverture : une sauvegarde jamais restaurée n'est pas une sauvegarde.

---

## 10. Mise à jour du site (à chaque nouvelle version)

```bash
# Backend
cd /srv/klata/backend && git pull
source .venv/bin/activate && pip install -r requirements.txt
python manage.py migrate
python manage.py collectstatic --noinput
python manage.py check --deploy
sudo systemctl restart klata-gunicorn klata-taches

# Frontend (construit sur le PC ou en CI, puis copié)
npm ci && npm run build          # dans frontend/
rsync -a --delete dist/ serveur:/srv/klata/site/
```

Faire la mise à jour aux heures creuses, et **sauvegarder la base juste avant** un `migrate`.

---

## Récapitulatif : les causes de panne les plus probables

| Si… | Alors les utilisateurs… |
|---|---|
| `lancer_taches` est arrêté | ne reçoivent plus de code SMS : connexion impossible |
| crédit Africa's Talking épuisé | idem |
| Redis est arrêté | reçoivent des erreurs sur l'API |
| `try_files … /index.html` manque | voient une page 404 en rechargeant |
| `client_max_body_size` trop petit | ne peuvent pas envoyer leurs photos (erreur 413) |
| `index.html` / `sw.js` en cache | gardent l'ancienne version après une mise à jour |
| certificat HTTPS expiré | ne peuvent plus ouvrir le site |
| disque plein | ne peuvent plus rien enregistrer |
| `runserver` au lieu de gunicorn | voient le site ramer puis tomber dès quelques dizaines de visiteurs |
