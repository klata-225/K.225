# Mise en ligne sur Vercel (offre gratuite)

Solution d'attente, le temps de choisir un serveur. Le plan pour un serveur
(nginx, PostgreSQL, Redis, gunicorn) reste dans [PRODUCTION.md](PRODUCTION.md).

| Partie | Projet Vercel | Dossier (Root Directory) | Adresse |
|---|---|---|---|
| Site | `klata` | `frontend` | https://www.klata.ci (klata.ci y renvoie) |
| API et administration | à créer | `backend` | https://api.klata.ci |

Les deux projets suivent la branche de production `backend/stabilisation`.

## Ce qui change par rapport à un serveur

| Besoin | Sur un serveur | Sur Vercel gratuit |
|---|---|---|
| Base de données | PostgreSQL local | PostgreSQL **Neon** (`DATABASE_URL`) |
| Photos des pièces | disque (`MEDIA_ROOT`) | **dans la base** (`STOCKAGE_FICHIERS=base`), servies par lien signé comme avant |
| Tâches de fond | `lancer_taches` en continu | `POST /api/v1/taches/` toutes les 10 min, par GitHub Actions (`.github/workflows/taches.yml`) |
| Redis | local | **Upstash** (`REDIS_URL`) |
| Fichiers statiques (admin) | nginx | Vercel lance `collectstatic` et les sert lui-même |

Limites à connaître :
- une requête ne dépasse pas 4,5 Mo : les photos sont réduites par le site avant l'envoi (environ 300 Ko) ;
- la base Neon gratuite fait 0,5 Go, soit environ 1 500 photos ;
- les tâches tournent toutes les 10 minutes, parfois avec quelques minutes de retard.
  Jèko prévient KLATA directement à chaque paiement (webhook) : la relecture n'est qu'un filet de sécurité.

## 1. Créer le projet backend

1. Vercel : **Add New → Project**, dépôt `klata-225/K.225`, ligne **backend (Django)**, **Import single project**.
2. Project Name : `klata-api`. Root Directory : `backend`. Ne pas encore cliquer sur Deploy si les variables ne sont pas prêtes.
3. **Storage** du projet : ajouter **Neon** (Postgres), puis **Upstash** (Redis). Neon crée `DATABASE_URL`.
   Recopier l'adresse `rediss://...` d'Upstash dans une variable `REDIS_URL`.

## 2. Variables d'environnement (Settings → Environment Variables)

Ne jamais les écrire dans le code, ni les envoyer par message.

| Variable | Valeur |
|---|---|
| `DEBUG` | `False` |
| `SECRET_KEY` | nouvelle valeur : `python -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `CHIFFREMENT_CLES` | nouvelle clé : `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `ALLOWED_HOSTS` | `api.klata.ci,klata-api.vercel.app` |
| `CORS_ALLOWED_ORIGINS` | `https://www.klata.ci,https://klata.ci` |
| `SITE_URL` | `https://www.klata.ci` |
| `ADMIN_URL` | chemin propre, ex. `gestion-` suivi de quelques lettres au hasard, puis `/` |
| `NUM_PROXIES` | `1` |
| `DATABASE_URL` | créée par Neon |
| `DB_CONN_MAX_AGE` | `0` |
| `REDIS_URL` | adresse `rediss://` d'Upstash |
| `STOCKAGE_FICHIERS` | `base` |
| `TACHES_SECRET` | `python -c "import secrets; print(secrets.token_urlsafe(32))"` |
| `SANTE_TACHES_RETARD_MINUTES` | `30` |
| `PAIEMENT_MODE` | `jeko` |
| `JEKO_API_KEY`, `JEKO_API_KEY_ID`, `JEKO_STORE_ID`, `JEKO_WEBHOOK_SECRET` | **nouvelle** clé Jèko (supprimer `k.225-dev`) |
| `SMS_BACKEND` | `console` tant qu'il n'y a pas de fournisseur SMS ; plus tard `africastalking`, avec ses identifiants (voir `.env.example`) |
| `DEMO_NUMEROS` | démonstration privée : numéros autorisés, séparés par des virgules (ex. `+2250700000101,+2250700000102`). Eux seuls peuvent se connecter, le code s'affiche à l'écran. **À vider** dès qu'Africa's Talking est branché. |

Garder une copie de ces valeurs dans `backend/.env.production` sur votre ordinateur
(ignoré par git) : elle sert à l'étape 3.

## 3. Créer les tables et le compte administrateur

Les tables sont créées et mises à jour **par Vercel**, à chaque mise en ligne en production
(`backend/vercel.json` → `vercel_build.py` → `migrate`, par l'adresse directe `DATABASE_URL_UNPOOLED`).
Depuis la Côte d'Ivoire, la base est trop loin (environ 0,3 s par requête) pour les migrations de données.

Le compte administrateur se crée depuis `backend/`, avec `backend/.env.production` complet
(dont `DATABASE_URL` = l'adresse directe de Neon) :

```
python outils/manage_production.py createsuperuser
```

## 4. Domaines

- Projet `klata` (site) : `klata.ci` et `www.klata.ci`.
- Projet `klata-api` : `api.klata.ci`.
- Chez le registrar, créer les enregistrements DNS que Vercel affiche.
- Site : variable `VITE_API_URL=https://api.klata.ci/api/v1`, puis redéployer le site.
- Jèko : adresse du webhook `https://api.klata.ci/api/v1/transaction/webhook/jeko/`.

## 5. Tâches de fond

GitHub, dépôt `klata-225/K.225` → **Settings → Secrets and variables → Actions** :
- secret `KLATA_TACHES_SECRET` : la même valeur que `TACHES_SECRET` ;
- variable `KLATA_API_URL` : `https://api.klata.ci`.

GitHub ne lance les tâches planifiées que depuis la **branche par défaut** du dépôt :
le fichier `.github/workflows/taches.yml` doit s'y trouver. Vérification :
onglet **Actions → Tâches de fond → Run workflow**, puis `GET https://api.klata.ci/api/v1/sante/`
doit répondre `"statut": "ok"`.

## 6. Plus tard : passer sur un serveur

1. `python outils/manage_production.py exporter_fichiers` sur le serveur (copie les photos de la base vers `MEDIA_ROOT`).
2. `STOCKAGE_FICHIERS=disque`, `MEDIA_ROOT` défini, puis suivre [PRODUCTION.md](PRODUCTION.md).
3. Lancer `lancer_taches` en service et désactiver `.github/workflows/taches.yml`.
