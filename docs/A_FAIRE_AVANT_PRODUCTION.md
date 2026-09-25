# KLATA — À faire avant la mise en production

Le développement se fait en local. Tout ce qui touche aux services externes (paiement, SMS, e-mail, stockage, hébergement) sera branché au passage en production. Cette liste sert à ne rien oublier. Cocher chaque ligne une fois faite.

## 1. Paiement (Genius Pay)

- [ ] **Encaissement** : écrire le mode `live` dans `backend/transaction/genius_pay.py` (aujourd'hui, seul le mode `simulation` existe, et `GENIUS_PAY_MODE=live` renvoie une erreur 503). Il faut les clés API et la documentation officielle.
- [ ] **Webhook** : remplacer le jeton partagé (`X-Genius-Webhook-Token`) par la signature HMAC du prestataire si Genius Pay en fournit une, et restreindre les adresses IP autorisées.
- [ ] **Versements** : aujourd'hui, `liberer` et `rembourser` ne font que changer un statut ; aucun argent ne bouge.
  - Brancher le versement à celui qui a trouvé la pièce (portefeuille, voir ci-dessous).
  - Brancher le remboursement au propriétaire.
- [ ] **Retraits Mobile Money** (Wave, Orange Money, MTN MoMo) : les demandes de retrait sont traitées **à la main** par l'administration (admin Django « Retraits » : marquer payé ou rejeter). À automatiser avec l'API de versement.
- [ ] **Paiements en double** : les traiter (références marquées `doublon` dans l'admin « Références de paiement »), et mettre en place une procédure de remboursement.
- [x] **Rapprochement interne** : `rapprocher_paiements` (chaque nuit dans `lancer_taches`) signale les écarts entre paiements reçus et dossiers.
- [ ] **Rapprochement avec Genius Pay** : ajouter à `transaction/rapprochement.py` la comparaison avec le relevé du prestataire (paiements reçus chez lui mais jamais notifiés), dès que l'API live est disponible.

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
- [ ] **Environnement de recette** (staging) : même configuration que la production, Genius Pay en bac à sable, pour tester avec de vrais téléphones.
- [ ] **Secrets** : `SECRET_KEY` longue et aléatoire (et `SECRET_KEY_FALLBACKS` pour la rotation), jeton du webhook, `DEBUG=False`, HTTPS.

## 6. Données à compléter ou vérifier

- [ ] **Commissariats** : 5 positions à confirmer sur place (25e, 33e, 40e, 41e, 42e), voir `backend/commissariat/data/commissariats_abidjan.json`.
- [ ] **Commissariats** : horaires et ouverture le week-end de chaque poste partenaire, selon les accords signés (tous acceptent les dépôts en semaine par défaut).
- [ ] **Commissariat de Songon** : vérifier son ouverture et l'ajouter s'il est en service.
- [ ] **Jours fériés** : saisir chaque année les fêtes musulmanes (Aïd el-Fitr, Tabaski, Maouloud, lendemain de la Nuit du Destin) dans l'admin « Jours fériés ». Les fêtes fixes et chrétiennes sont chargées jusqu'en 2030.
- [ ] **Agents** : créer les comptes des agents de chaque poste partenaire (admin : compte, puis profil Agent).
- [ ] **Mentions légales** : afficher « © contributeurs OpenStreetMap » (licence ODbL) partout où des positions ou des cartes sont montrées.

## 7. Villes suivantes (versions à venir)

- [ ] Pour ouvrir une ville : cocher « Service KLATA disponible » dans l'admin « Villes », ajouter ses communes, puis ses commissariats avec leurs positions vérifiées.

## 8. Prévu, pas encore fait

- [ ] **Langues** : anglais, puis messages audio ou pictogrammes (dioula, baoulé). Demande d'abord d'extraire tous les textes des écrans.
- [ ] **Code unique par pack** : aujourd'hui, chaque pièce d'un pack garde ses codes DEP et RET.
- [ ] **API pour les partenaires** (banques, ONECI) : à concevoir avec eux.
- [ ] **Pilote** : ouvrir 3 ou 4 commissariats avant les 44, avec formation des agents (connexion par SMS, dépôt avec photo, restitution par QR, inventaire mensuel) et un numéro d'assistance.
- [ ] **Équipe KLATA** : créer les comptes « staff » (admin Django) pour la page Supervision et la validation des pièces d'identité avant versement.

