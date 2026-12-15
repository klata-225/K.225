# KLATA — Avant et pendant la production

La liste unique de ce qu'il faut faire. Cocher chaque ligne une fois faite.
Le « comment » technique (serveur, nginx, variables) est dans [DEPLOIEMENT.md](DEPLOIEMENT.md).
Ce qui a changé récemment est dans [CHANGEMENTS.md](CHANGEMENTS.md).

---

## A. Avant l'ouverture

### 1. Le serveur
- [ ] **Louer un VPS Linux** (2 vCPU, 4 Go, 80 Go SSD minimum) et un nom de domaine.
  *Pourquoi :* un seul serveur porte le site, l'API, la base et Redis au lancement.
- [ ] **Installer nginx, PostgreSQL et Redis**, avec HTTPS (Let's Encrypt), puis suivre la première installation
  (DEPLOIEMENT.md, section 7). gunicorn et psycopg s'installent avec `requirements.txt`.
  *Pourquoi :* Django refuse de démarrer en production sans Redis, et Jèko exige HTTPS.
- [ ] **Lancer `lancer_taches` en service permanent.**
  *Pourquoi :* c'est lui qui envoie les SMS et applique les délais. Arrêté, plus rien ne part.
- [ ] **Remplir le `.env` de production** (liste dans DEPLOIEMENT.md, section 5).
  *Pourquoi :* il manque une variable obligatoire → le serveur refuse de démarrer, c'est voulu.
- [ ] **Retirer `PACK_PRIX`, `PACK_PART_POLICE`, `PACK_COMMISSION_KLATA`** de l'environnement.
  *Pourquoi :* ancienne règle des packs ; Django refuse de démarrer tant qu'elles y sont.
- [ ] **Sauvegardes nocturnes** (base + photos, chiffrées, hors du serveur) et **un test de restauration**.
  *Pourquoi :* une sauvegarde jamais restaurée n'est pas une sauvegarde.
- [ ] **Garder `CHIFFREMENT_CLES` en lieu sûr**, hors du serveur.
  *Pourquoi :* la perdre rend tous les numéros de pièce illisibles, définitivement.
- [ ] **Surveillance** : brancher `GET /api/v1/sante/` sur UptimeRobot (ou équivalent) et `SENTRY_DSN`.
  *Pourquoi :* savoir qu'il y a une panne avant les utilisateurs.

### 2. Paiement (Jèko)
- [ ] **Nouvelle clé API** pour la production, collée directement dans le `.env` ; supprimer la clé `k.225-dev`.
  *Pourquoi :* cette clé a circulé dans une conversation.
- [ ] **Webhook** : `https://<domaine>/api/v1/transaction/webhook/jeko/`, et son secret dans `JEKO_WEBHOOK_SECRET`.
  *Pourquoi :* c'est par là que Jèko confirme les paiements. Jèko le coupe sans prévenir après 15 échecs.
- [ ] **Restriction par adresse IP** dans le Dashboard Jèko : seule l'adresse du serveur.
- [ ] **Relever le plafond d'encaissement** dans le cockpit Jèko.
- [ ] **Premier vrai paiement de 100 F** (frais d'annonce), puis vérifier le montant dans le cockpit.
  *Pourquoi :* Jèko n'a pas de mode test ; les montants de l'API sont en centimes.

### 3. SMS (Africa's Talking)
- [ ] **Configurer et tester l'envoi réel** (`SMS_BACKEND=africastalking`).
  *Pourquoi :* le code n'a jamais été testé avec de vrais identifiants.
- [ ] **Faire valider le nom d'expéditeur « KLATA »** (plusieurs jours de délai).
- [ ] **Alerte de solde** sur le compte SMS.
  *Pourquoi :* crédit épuisé = plus personne ne peut se connecter.

### 4. Le remboursement (Axell)
- [ ] **Brancher le remboursement réel** du propriétaire (Jèko ou à la main avec une liste).
  *Pourquoi :* aujourd'hui, `rembourser()` change seulement le statut et envoie déjà « vous a été remboursé ».
  Le SMS doit dire « en cours », puis « effectué » quand l'argent est renvoyé.
  Cas concernés : pièce non déposée à temps, pièce non conforme au guichet, remboursement forcé par l'admin.

### 5. Légal
- [ ] **Compléter les « [À compléter : …] »** de `frontend/src/content/legal.tsx` : raison sociale, RCCM et siège
  d'AfriDigital, directeur de la publication, hébergeur, contact, récépissé ARTCI, contact pour les données.
  *Pourquoi :* ils s'affichent tels quels sur le site.
- [ ] **Déclaration à l'ARTCI** (loi n° 2013-450) et validation par un juriste des durées de conservation
  (1 an après clôture, 1 an pour une perte sans suite, 10 ans pour les traces de paiement).
- [ ] **Mention « © contributeurs OpenStreetMap »** partout où des positions de postes sont montrées.

### 6. Commissariats et équipe
- [ ] **Choisir les postes partenaires** et décocher « Accepte les dépôts » pour tous les autres.
  *Pourquoi :* à l'installation, les 44 postes d'Abidjan acceptent les dépôts. Un inventeur pourrait choisir un
  poste où personne ne connaît KLATA.
- [ ] **Confirmer sur place** 5 positions de postes (25e, 33e, 40e, 41e, 42e) et vérifier Songon.
  *Pourquoi :* une seule source en ligne pour ces postes ; un point faux envoie l'inventeur au mauvais endroit.
- [ ] **Week-ends** : les postes sont ouverts 24h/24, mais un dépôt KLATA demande un agent formé.
  En semaine, 08h00 – 17h00 est déjà réglé partout. Le week-end est fermé par défaut : dans l'admin, cocher
  « Ouvert le week-end » et saisir les horaires seulement là où un agent formé est présent.
- [ ] **Vérifier le numéro de téléphone** de chaque poste partenaire (trouvé en ligne ; 3 postes n'en ont pas).
- [ ] **Créer les comptes des agents** (compte, puis profil Agent avec mot de passe provisoire remis en main propre).
- [ ] **Former les agents** : connexion par matricule, dépôt avec photo, restitution par QR, bouton
  « la pièce ne correspond pas au dossier », inventaire.
- [ ] **Créer les comptes de l'équipe KLATA** (staff) pour la supervision et la validation des pièces d'identité.
- [ ] **Saisir les fêtes musulmanes** de l'année dans l'admin « Jours fériés ».

### 7. Recette du pilote — « prêt » veut dire que ces 7 étapes passent
Avec de vraies personnes, sur un seul commissariat :
- [ ] 1. Une personne déclare sa perte **sans compte**, avec son numéro.
- [ ] 2. Une autre déclare la même pièce trouvée et paie ses 100 F.
- [ ] 3. La première retrouve la pièce en cherchant son nom, s'inscrit, et sa déclaration est **rattachée**.
- [ ] 4. Celle qui a trouvé la pièce **ouvre l'accès** ; la propriétaire voit l'aperçu flouté, reconnaît sa pièce, paie.
- [ ] 5. La pièce est déposée ; l'officier ouvre le dossier **par son code**, vérifie, enregistre.
- [ ] 6. La propriétaire vient avec son code, scanne le QR, repart avec sa pièce.
- [ ] 7. Celle qui a rendu la pièce voit sa récompense créditée et la **retire** sur son Mobile Money.

---

## B. Pendant la production

### Chaque jour
- **Retraits Mobile Money** à traiter dans l'admin « Retraits » (marquer payé ou rejeter).
  *Pourquoi :* les versements sont manuels ; la pièce d'identité du demandeur doit être validée avant.
- **Remboursements** à faire (tant qu'ils ne sont pas automatiques).
- **Paiements en double** : admin « Références de paiement », statut `doublon` → rembourser.
- **Alertes** : santé du site (`/api/v1/sante/`), erreurs Sentry, crédit SMS.

### Chaque semaine
- **Supervision** : pièces en garde depuis plus de 7 jours, dépôts en litige (pièce non conforme ou volée).
  *Pourquoi :* rien n'est versé sans restitution ; une pièce oubliée bloque l'argent de l'inventeur.
- **Rapprochement des paiements** : lire le rapport de `rapprocher_paiements` (lancé chaque nuit).
- **Journal du guichet** : `python manage.py verifier_journal` doit répondre « Journal intègre ».
  *Pourquoi :* chaque acte des agents (dépôt, remise, non-conformité) est chaîné ; une modification se voit.

### Chaque mois
- **Reverser la part de la police** à chaque poste (pièces restituées du mois).
- **Tester une restauration** de sauvegarde.
- **Inventaire du coffre** dans chaque poste (fait par les agents dans l'application).
- **Postes et agents** : un agent parti ou muté → désactiver son compte ; un poste sans agent formé →
  décocher « Accepte les dépôts » (et « Ouvert le week-end » si plus personne le week-end).
- **Espace disque** et **mémoire** du serveur.

### Chaque année
- **Fêtes musulmanes** à saisir dans « Jours fériés ».
- **Nom de domaine** et contrat serveur à renouveler (activer le renouvellement automatique).
- **Conditions d'utilisation** : si elles changent, augmenter `CGU_VERSION` (l'accord est redemandé).

### À chaque mise à jour du site
Sauvegarder la base, puis suivre DEPLOIEMENT.md, section 9 (`migrate` compris). Aux heures creuses.

---

## C. Plus tard (pas bloquant)

- **Versements automatiques** (retraits, part de la police) par l'API de transfert Jèko (1,5 % de frais).
- **Pourboire dans un pack** : le serveur le refuse aujourd'hui ; l'écran de paiement du pack ne le propose pas.
- **Rappels répétés** au propriétaire dont la pièce attend au poste (aujourd'hui : un seul, au 7ᵉ jour).
- **Code unique par pack** au guichet (aujourd'hui, un code DEP et RET par pièce).
- **Masquage ciblé de l'aperçu** : lire la photo (OCR, RapidOCR en tâche de fond) pour ne cacher que le numéro et
  quelques lettres du nom, au lieu de flouter toute la photo. Si la lecture échoue : flou complet.
  *Attend :* des photos d'exemple de chaque pièce (recto, verso, anciens et nouveaux modèles), gardées hors du
  dépôt, et les règles pour la carte bancaire, la carte grise et l'attestation.
- **Contrôle de péremption** : date d'expiration saisie puis comparée à la photo. Attend les mêmes modèles.
- **Notifications Push** (Firebase) et **e-mails** d'alerte à l'équipe.
- **Langues** : anglais, puis audio ou pictogrammes (dioula, baoulé).
- **Stockage objet** (S3 ou équivalent) pour les photos.
- **Villes suivantes** : cocher « Service KLATA disponible », ajouter communes et commissariats.
- **API partenaires** (banques, ONECI).
