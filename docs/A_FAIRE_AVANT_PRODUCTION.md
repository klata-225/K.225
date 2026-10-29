# KLATA — À faire avant la mise en production

Le développement se fait en local. Tout ce qui touche aux services externes (paiement, SMS, e-mail, stockage, hébergement) sera branché au passage en production. Cette liste sert à ne rien oublier. Cocher chaque ligne une fois faite.

## 1. Paiement (Jèko)

Jèko n'a **pas d'environnement de test** : avec `PAIEMENT_MODE=jeko`, chaque paiement déplace de l'argent réel.

- [x] **Encaissement** : `backend/transaction/paiement.py` (paiement en ligne Jèko, mode `redirect`, montants en centimes). Requête validée par l'outil `review` du serveur MCP Jèko.
- [x] **Webhook** : `POST /api/v1/transaction/webhook/jeko/`, signature `Jeko-Signature` (HMAC-SHA256 du corps brut) vérifiée avant toute lecture.
- [x] **Paiements échoués et webhooks manqués** : Jèko n'envoie rien pour un échec, et ne réessaie que trois secondes. `lancer_taches` demande l'issue des paiements en attente toutes les 5 minutes (`verifier_paiements_en_attente`).
- [ ] **Compte Jèko** : créer le compte entreprise (Dashboard Business), activer l'accès API depuis l'application Jèko Business (sinon `403 business_not_enabled_for_api_access`), créer un **magasin dédié aux tests**.
- [ ] **Clés** : renseigner `JEKO_API_KEY`, `JEKO_API_KEY_ID`, `JEKO_STORE_ID` (Paramètres > API & Webhooks) et `SITE_URL`.
- [ ] **Webhook à déclarer à la main** dans le Dashboard (Paramètres > API & Webhooks), au niveau du **magasin** KLATA, puis copier le secret affiché dans `JEKO_WEBHOOK_SECRET` (il n'est montré qu'une fois). Un webhook désactivé après 15 échecs ne se réactive pas seul : le supprimer et le recréer.
- [ ] **Premier paiement réel** de 100 FCFA (frais d'annonce) sur le magasin de test, avec un vrai téléphone, pour chaque moyen (Wave, Orange Money, MTN MoMo, Moov Money).
- [ ] **Restriction par adresse IP** (facultatif) : déclarer l'adresse publique du serveur dans le Dashboard, une par une (pas de CIDR).
- [ ] **Frais Jèko** : 1,5 % sur chaque encaissement et chaque reversement Mobile Money. Ils ne sont pas encore dans la grille (inventeur / police / KLATA) : décider qui les supporte.
- [ ] **Versements** : aujourd'hui, `liberer` et `rembourser` ne font que changer un statut ; aucun argent ne bouge.
  - Brancher le versement à celui qui a trouvé la pièce (portefeuille, voir ci-dessous).
  - Brancher le remboursement au propriétaire.
- [ ] **Retraits Mobile Money** (Wave, Orange Money, MTN MoMo) : les demandes de retrait sont traitées **à la main** par l'administration (admin Django « Retraits » : marquer payé ou rejeter). À automatiser avec les transferts Jèko (contact bénéficiaire puis transfert, débité du solde du magasin).
- [ ] **Paiements en double** : les traiter (références marquées `doublon` dans l'admin « Références de paiement »), et mettre en place une procédure de remboursement.
- [x] **Rapprochement interne** : `rapprocher_paiements` (chaque nuit dans `lancer_taches`) signale les écarts entre paiements reçus et dossiers.
- [x] **Rapprochement avec Jèko** : chaque paiement en attente est vérifié auprès de Jèko pendant 48 h (`PAIEMENT_SUIVI_HEURES`).

## 2. SMS (Africa's Talking)

- [ ] Configurer `SMS_BACKEND=africastalking` et les variables `AFRICASTALKING_USERNAME`, `AFRICASTALKING_API_KEY` et `AFRICASTALKING_SENDER_ID` (nom d'expéditeur « KLATA » à faire valider).
- [ ] Tester l'envoi réel : le code est écrit (`backend/base/sms.py`) mais n'a jamais été testé avec de vrais identifiants.
- [x] **File d'envoi** : les SMS de notification passent par `EnvoiSMS`, relancés en cas d'échec par `lancer_taches` (admin « File d'envoi des SMS »). Les codes OTP restent envoyés pendant la requête.
- [ ] Ajuster les plafonds (`SMS_OTP_MAX_PAR_HEURE`, `OTP_ENVOIS_MAX_24H`) selon le budget SMS.

## 3. E-mail et notifications Push

- [ ] Configurer l'envoi d'e-mails (`EMAIL_*`, `ADMINS`) pour les alertes d'erreur et les rapports à l'administration.
- [ ] Notifications Push (Firebase) : le canal existe dans le modèle (`PUSH`, `LES_DEUX`), mais rien n'est envoyé.

## 4. OCR (lecture automatique de la pièce en photo) — reporté

- [ ] Il n'y a pas d'OCR : l'ancienne simulation du frontend a été retirée (elle remplissait le formulaire avec des identités fictives). Le déclarant saisit le nom et le numéro.
- [ ] Choisir le service :
  - **Google Cloud Vision** : payant et fiable ;
  - **Tesseract** : gratuit, hébergé par nous, moins fiable sur les photos prises au téléphone.
- [ ] Protection des données : les photos de pièces d'identité ne doivent être envoyées à un service externe qu'avec le consentement de l'utilisateur, et ne pas y être conservées.

## 5. Hébergement et déploiement

- [ ] **Serveur d'application** : ajouter gunicorn (ou uvicorn) et un Dockerfile. L'intégration continue existe (`.github/workflows/ci.yml` : migrations, tests, types, build, parcours Playwright) ; y ajouter `manage.py check --deploy` avec les variables de production.
- [ ] **Base de données** : PostgreSQL recommandé (`DB_ENGINE=postgresql`, `psycopg[binary]`) ; MySQL reste possible. Sauvegardes quotidiennes de la base **et** des photos, avec un test de restauration mensuel.
- [ ] **Redis** (`REDIS_URL`) : obligatoire en production pour les limites de débit partagées.
- [ ] **Proxy** : déclarer le nombre de proxys de confiance (`NUM_PROXIES=1` derrière nginx).
- [ ] **Fichiers statiques** : WhiteNoise ou nginx.
- [ ] **Photos de pièces d'identité** : stockage **privé** (S3 ou équivalent), avec des liens signés de courte durée. Elles ne doivent jamais être servies publiquement dans `/media/`.
- [ ] **Processus de fond** : lancer `python manage.py lancer_taches` en service permanent (systemd, ou NSSM sous Windows). Il relance les SMS, traite les délais toutes les 15 minutes, purge les données et rapproche les paiements chaque jour.
- [ ] **Supervision** : `LOG_FORMAT=json` et centralisation des journaux (chaque ligne porte l'identifiant de requête) ; `pip install sentry-sdk` et `SENTRY_DSN` ; endpoint de santé à ajouter.
- [ ] **Chiffrement** : générer `CHIFFREMENT_CLES` (obligatoire en production) et la conserver dans un coffre de secrets : sans elle, les numéros de pièce sont illisibles. Durée de conservation : `DUREE_CONSERVATION_JOURS` (365 par défaut) à valider avec un juriste (ARTCI).
- [ ] **Frontend** : le serveur web doit renvoyer `index.html` pour toutes les adresses de l'application (`/espace`, `/commissariat`, `/suivi`…). Le service worker (application installable) exige HTTPS.
- [ ] **En-têtes de sécurité du frontend** : le build pose une CSP en balise meta (`vite.config.ts`, `politiqueSecurite`). La poser aussi en en-tête HTTP sur `index.html`, avec `frame-ancestors` (ignoré en meta) ; ajouter l'origine de l'API dans `img-src` et `connect-src` si elle est sur un autre domaine (`VITE_API_URL`) :
  `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://api.dicebear.com https://is1-ssl.mzstatic.com; connect-src 'self'; media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`
  Avec : `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=31536000`. Servir `sw.js` et `index.html` sans cache (`Cache-Control: no-cache`) et `/assets/*` en `Cache-Control: public, max-age=31536000, immutable`. Jèko n'est jamais appelé depuis la page (le navigateur est simplement redirigé vers sa page de paiement) : rien à ajouter à `connect-src`/`form-action`.
- [ ] **Environnement de recette** (staging) : même configuration que la production, Jèko sur un magasin dédié aux tests (pas de bac à sable), pour tester avec de vrais téléphones.
- [ ] **Secrets** : `SECRET_KEY` longue et aléatoire (et `SECRET_KEY_FALLBACKS` pour la rotation), jeton du webhook, `DEBUG=False`, HTTPS.

## 6. Données à compléter ou vérifier

- [ ] **Commissariats** : 5 positions à confirmer sur place (25e, 33e, 40e, 41e, 42e), voir `backend/commissariat/data/commissariats_abidjan.json`.
- [ ] **Commissariats** : horaires et ouverture le week-end de chaque poste partenaire, selon les accords signés (tous acceptent les dépôts en semaine par défaut).
- [ ] **Commissariat de Songon** : vérifier son ouverture et l'ajouter s'il est en service.
- [ ] **Jours fériés** : saisir chaque année les fêtes musulmanes (Aïd el-Fitr, Tabaski, Maouloud, lendemain de la Nuit du Destin) dans l'admin « Jours fériés ». Les fêtes fixes et chrétiennes sont chargées jusqu'en 2030.
- [ ] **Agents** : créer les comptes des agents de chaque poste partenaire (admin : compte, puis profil Agent).
- [ ] **Mentions légales** : afficher « © contributeurs OpenStreetMap » (licence ODbL) partout où des positions ou des cartes sont montrées.
- [ ] **Mentions légales à compléter** (`frontend/src/content/legal.tsx`, repères « [À compléter : …] » visibles sur la page) : éditeur (raison sociale, RCCM, siège), directeur de la publication, hébergeur, contact, récépissé ou autorisation ARTCI, durée de conservation, contact pour les droits sur les données.

## 7. Villes suivantes (versions à venir)

- [ ] Pour ouvrir une ville : cocher « Service KLATA disponible » dans l'admin « Villes », ajouter ses communes, puis ses commissariats avec leurs positions vérifiées.

## 8. Prévu, pas encore fait

- [ ] **Langues** : anglais, puis messages audio ou pictogrammes (dioula, baoulé). Demande d'abord d'extraire tous les textes des écrans.
- [ ] **Code unique par pack** : aujourd'hui, chaque pièce d'un pack garde ses codes DEP et RET.
- [ ] **API pour les partenaires** (banques, ONECI) : à concevoir avec eux.
- [ ] **Pilote** : ouvrir 3 ou 4 commissariats avant les 44, avec formation des agents (connexion par SMS, dépôt avec photo, restitution par QR, inventaire mensuel) et un numéro d'assistance.
- [ ] **Équipe KLATA** : créer les comptes « staff » (admin Django) pour la page Supervision et la validation des pièces d'identité avant versement.

## 9. Recette du pilote — ce que veut dire « prêt »

KLATA est prêt pour un pilote quand ces sept étapes passent **de bout en bout, avec de vraies
personnes, sur un seul commissariat partenaire**. Tant qu'une seule bloque, le produit n'est pas prêt.

- [ ] 1. Une personne déclare sa perte **sans compte**, avec son numéro.
- [ ] 2. Une autre déclare la même pièce trouvée et paie ses 100 FCFA.
- [ ] 3. La première la retrouve à l'écran en cherchant son nom, s'inscrit, et **retrouve sa déclaration rattachée automatiquement** à son compte.
- [ ] 4. Celle qui a trouvé la pièce compare les informations et **ouvre l'accès** ; la propriétaire voit la photo (numéro masqué), reconnaît sa pièce, paie.
- [ ] 5. Celle qui a trouvé annonce son rendez-vous et dépose la pièce ; l'officier ouvre le dossier **par son code**, vérifie les deux identités, enregistre.
- [ ] 6. La propriétaire vient avec son code ; l'officier vérifie nom, prénoms et lieu de naissance, elle scanne le QR, elle repart avec sa pièce.
- [ ] 7. Celle qui a rendu la pièce voit sa récompense créditée et la retire sur son Mobile Money.

## 10. Questions produit à trancher

Elles bloquent du code : tant qu'elles ne sont pas tranchées, le comportement reste approximatif.

- [ ] **Pack multi-documents à 15 000 FCFA** : s'applique-t-il seulement quand les pièces viennent
      d'une **même** personne (un portefeuille entier) ? Hypothèse retenue pour l'instant : oui. Quand
      plusieurs personnes ont trouvé chacune une pièce, chacune touche la récompense de la sienne, au tarif unitaire.
- [ ] **Demandes d'accès simultanées** sur une même pièce : combien en autoriser ?
- [ ] **Durée de validité d'un accès accordé** avant qu'il n'expire.
- [ ] **Pièce déposée que personne ne vient récupérer** : que devient-elle, et au bout de combien de temps ?

## 11. Les règles du produit, pour mémoire

Ce que le code doit respecter. Ces décisions sont prises ; elles ne se rediscutent pas à chaque écran.

1. **Un seul compte par personne**, identifié par un numéro de téléphone vérifié par SMS. Pas de type
   de compte : le rôle appartient au **dossier**, pas au compte. La même personne peut avoir une pièce
   perdue et une pièce trouvée en cours.
2. **Déclarer une perte ne demande aucune inscription.** Le numéro est obligatoire : c'est la clé de rattachement.
3. **La correspondance s'affiche à l'écran**, pendant la recherche — pas par notification. C'est là qu'on
   propose l'inscription.
4. **À l'inscription, fusion sur le numéro.** Si le numéro a déjà un compte, la création est refusée :
   « ce numéro a déjà un compte, connectez-vous ».
5. **C'est la personne qui détient la pièce qui accorde l'accès**, après comparaison des informations —
   ou qui refuse, et le propriétaire est prévenu.
6. **Avant paiement, photo et informations partiellement masquées** (numéro caché). Tout se dévoile après paiement.
7. **Le paiement vient en dernier**, après vérification visuelle. Puis rendez-vous de dépôt, dépôt au
   commissariat, retrait par le propriétaire avec son code.
8. **Notifications par SMS et dans l'application.**
9. **Tarifs** : perte gratuite ; trouvaille 100 FCFA ; récompense (prix client = inventeur + police + KLATA net) :
   CNI et attestation d'identité 5 000 = 4 000 + 550 + 450 ; permis et carte grise 7 000 = 5 500 + 800 + 700 ;
   passeport et carte bancaire 10 000 = 8 000 + 1 000 + 1 000 ; pack multi-documents 15 000 dès 3 pièces
   = 10 000 + 1 500 + 3 500 (montants fixes `PACK_PRIX`, `PACK_PART_POLICE`, `PACK_COMMISSION_KLATA`).
   La part brute de KLATA (police + net) est calculée, la police étant reversée au poste qui rend la pièce.

> Ce document remplace l'ancienne `FEUILLE_DE_ROUTE.md`, supprimée pour éviter deux listes qui divergent.
