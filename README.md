# KLATA — Restitution des pièces perdues, par le commissariat

KLATA met en relation la personne qui a perdu une pièce (CNI, passeport, permis, carte grise, attestation
d'identité, carte bancaire) et celle qui l'a trouvée. Le propriétaire paie une récompense, bloquée par KLATA ;
la pièce est déposée dans un commissariat partenaire ; l'argent n'est versé qu'une fois la pièce rendue.

Développé par AfriDigital — Vincent André Djabia et Christ Axell Omepieu.

| Document | Pour quoi faire |
|---|---|
| [docs/PRODUCTION.md](docs/PRODUCTION.md) | Ce qu'il faut faire **avant** et **pendant** la production |
| [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) | Le guide technique : serveur, nginx, variables, fichiers sensibles |
| [docs/CHANGEMENTS.md](docs/CHANGEMENTS.md) | Ce qui a changé récemment (à lire après un `git pull`) |
| [backend/.env.example](backend/.env.example) | Toutes les variables, expliquées |
| `/api/v1/docs/` | La documentation de l'API (Swagger), à jour par construction |

---

## 1. Technologies

| Élément | Technologie |
|---|---|
| Backend | Django 6 + Django REST Framework (Python 3.12+, 3.13 en CI) |
| Frontend | React + TypeScript + Vite (dossier `frontend/`), application installable (PWA) |
| Back-office | Admin Django, thème Unfold (`backend/templates/`) |
| Connexion | Code par SMS + JWT ; agents de police : matricule + mot de passe |
| Paiement | Jèko (Wave, Orange Money, MTN, Moov, Djamo) ; `simulation` en local |
| SMS | Africa's Talking ; `console` en local |
| Base | PostgreSQL en production ; SQLite en local et en CI |
| Tests | Tests Django (backend), Playwright (parcours dans le navigateur) |

---

## 2. Démarrer en local

**Backend**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Linux/macOS : source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env            # garder DEBUG=True, PAIEMENT_MODE=simulation, EXPOSE_OTP=True
python manage.py migrate          # crée aussi les types de documents et leurs tarifs
python manage.py createsuperuser  # identifiant = téléphone au format +225XXXXXXXXXX
python manage.py runserver
python manage.py lancer_taches    # second terminal : SMS, délais, purge
```

**Frontend** (backend lancé)

```bash
cd frontend
npm install
npm run dev                       # http://localhost:3000
```

**Bon à savoir**
- **Jèko ne marche pas en local** : garder `PAIEMENT_MODE=simulation` (paiements confirmés automatiquement).
- Avec `EXPOSE_OTP=True`, le code de connexion s'affiche dans la fenêtre de connexion.
- Les SMS s'écrivent dans la console du serveur, numéros et codes masqués.
- Vite relaie `/api` vers `http://127.0.0.1:8000` : pas de CORS à configurer.
- Agents de police : dans l'admin, créer le compte puis le profil « Agent » avec un mot de passe provisoire.
  L'agent se connecte sur `/commissariat` avec son matricule.

---

## 3. Lancer les tests

**Backend** — sur SQLite et paiement simulé, même si le `.env` local dit autre chose :

```powershell
cd backend
$env:PYTHONUTF8=1; $env:DEBUG="True"; $env:PAIEMENT_MODE="simulation"; $env:DB_ENGINE="sqlite"; $env:EXPOSE_OTP="False"
.venv\Scripts\python manage.py test
```

**Parcours dans le navigateur** (Playwright, plus long) :

```bash
cd frontend
npm run test:e2e:dev              # sur le serveur de développement
npm run test:e2e                  # aussi sur le site construit (~20 min)
```

---

## 4. Le parcours d'un dossier

1. **Perte** : déclarée gratuitement, avec ou sans compte (le numéro de téléphone suffit).
2. **Découverte** : la personne qui a trouvé la pièce la déclare (photos, nom, numéro) et paie **100 F** pour
   publier l'annonce.
3. **Correspondance** : le propriétaire est prévenu (SMS et application) ou retrouve la pièce en cherchant son nom.
4. **« C'est ma pièce »** : la personne qui a trouvé compare les informations et **accorde l'accès** (48 h pour
   répondre).
5. **Paiement** (72 h après l'accord) : le propriétaire voit un aperçu flouté et la fin du numéro, puis paie. L'argent
   est bloqué. Pourboire facultatif (jusqu'à 5 000 F, entièrement pour l'inventeur).
6. **Dépôt** au commissariat sous **48 h ouvrées**, avec le code `DEP-…`. Sinon, le dossier est annulé et remboursé.
7. **Restitution** : le propriétaire vient avec son code `RET-…` et une pièce d'identité, scanne le QR de décharge
   depuis son compte ; l'agent confirme. **La récompense est alors créditée** sur le solde de l'inventeur.
8. **Retrait** vers Mobile Money (minimum 500 F, traité par l'équipe).

Si la pièce ne correspond pas au dossier au guichet, l'agent **annule tout**. Une pièce jamais retirée reste au poste :
**rien n'est versé sans restitution.**

---

## 5. Tarifs

| Pièce | Prix | Inventeur | Police | KLATA | Dans un pack |
|---|---|---|---|---|---|
| CNI, attestation d'identité | 3 000 F | 2 500 | 300 | 200 | 2 500 |
| Permis, carte grise | 7 000 F | 5 500 | 800 | 700 | 5 500 |
| Passeport, carte bancaire | 10 000 F | 8 000 | 1 000 | 1 000 | 8 000 |

- **Pack** : dès 2 pièces d'un même propriétaire trouvées par la même personne ; somme des prix en pack,
  **jamais plus de 15 000 F** ; 80 % inventeur, 10 % police, 10 % KLATA.
- **Annonce d'une pièce trouvée** : 100 F. **Déclaration de perte** : gratuite.
- Les tarifs se règlent dans le back-office (« Types de documents ») ; le site les lit depuis l'API.

---

## 6. Structure

```
backend/
├── klata/          # settings, urls
├── api/            # routes /api/v1/, santé, fichiers signés, supervision
├── base/           # utilitaires, SMS, chiffrement, purge, lancer_taches
├── compte/         # comptes, OTP, consentement, suppression
├── document/       # types et tarifs, pertes, découvertes, correspondances
├── transaction/    # dossiers, paiement Jèko, pack, portefeuille, retraits
├── commissariat/   # postes, agents, dépôts, restitution, journal du guichet
├── notification/   # notifications et file des SMS
├── localisation/   # villes, découpage de la Côte d'Ivoire, jours fériés
├── temoignage/     # avis
├── templates/      # design du back-office
└── tests/          # unit, feature, smoke, support
frontend/
├── src/            # application React
└── e2e/            # parcours Playwright
docs/               # production, déploiement, changements, communication
```

---

## 7. Données de référence

- **172 villes** de Côte d'Ivoire ; seule **Abidjan** est ouverte (« Service KLATA disponible » dans l'admin).
- **44 commissariats** d'Abidjan (`commissariat/data/commissariats_abidjan.json`), dont 5 positions à confirmer.
- **Jours fériés** 2026–2030 ; les fêtes musulmanes se saisissent chaque année dans l'admin.
- Positions : © contributeurs OpenStreetMap (licence ODbL).
