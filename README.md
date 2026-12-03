# KLATA — Plateforme de récupération de documents perdus

> **État du backend** — démarrage, API, règles métier, correspondance avec le frontend et limites restantes.
> Le backend a été stabilisé en septembre 2026 et suit le circuit du frontend (demande d'accès, déclaration sans compte, remise au commissariat). Les 15 points de l'audit de septembre 2026 sont corrigés, et le pack, le portefeuille et les témoignages sont en place : il démarre, ses migrations sont à jour et 382 tests passent. Les points de l'audit avant production d'octobre 2026 hors paiement sont corrigés (`tests/feature/test_correctifs_audit_production.py`).
> Ce qui reste à brancher avant la production (paiement, SMS, e-mail, OCR, hébergement) : [docs/A_FAIRE_AVANT_PRODUCTION.md](docs/A_FAIRE_AVANT_PRODUCTION.md).
> Prochaine étape : connecter le frontend (voir section 5 et l'annexe).

---

## 1. Vue d'ensemble du projet

| Élément | Technologie |
|---|---|
| Backend | Django 6.0.7 + Django REST Framework 3.17.1 (Python 3.12 ou plus récent) |
| Auth | OTP par SMS + JWT (SimpleJWT, rotation et liste noire des jetons) |
| SMS | `console` (logs) en développement, Africa's Talking en production |
| Paiement | Jèko (`PAIEMENT_MODE=jeko`) : Wave, Orange Money, MTN, Moov, Djamo ; mode `simulation` en local |
| Base de données | SQLite par défaut, MySQL via `DB_ENGINE=mysql` |
| Documentation API | Swagger sur `/api/v1/docs/` (activé si `DEBUG=True`) |
| Frontend | Vite + React (dossier `frontend/`, pas encore connecté au backend) |

**Concept métier** : un *inventeur* trouve un document perdu et le déclare. Un *perdant* déclare sa perte. Le système fait correspondre les deux (rapprochement), le perdant paie une récompense en séquestre, le document est remis, et l'inventeur reçoit sa part après libération.

---

## 2. Démarrage

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows (Linux/macOS : source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env            # puis adapter les valeurs
python manage.py migrate          # crée aussi les 6 types de documents et leurs tarifs
python manage.py createsuperuser  # identifiant = téléphone au format +225XXXXXXXXXX
python manage.py runserver
python manage.py test             # 382 tests
python manage.py lancer_taches    # processus de fond : SMS, délais, purge, rapprochement des paiements
```

Frontend (dans un second terminal, backend lancé) :

```bash
cd frontend
npm install
npm run dev                       # http://localhost:3000
npm run test:e2e                  # parcours et accessibilité dans Chromium, sur vite dev puis sur le site construit (~20 min ; E2E_PYTHON = Python du backend)
npm run test:e2e:dev              # seulement vite dev ; test:e2e:build : seulement le site construit (CSP, service worker)
```

- Vite relaie `/api` et `/media` vers `http://127.0.0.1:8000` : pas de CORS à configurer. Autre port : `VITE_BACKEND_URL` (voir `frontend/.env.example`).
- En local, garder `EXPOSE_OTP=True` (le code s'affiche dans la fenêtre de connexion) et `PAIEMENT_MODE=simulation` : les paiements sont confirmés automatiquement par `POST /api/v1/transaction/simulation/payer/`, route qui n'existe qu'avec `DEBUG=True`.
- Le QR de décharge affiché au guichet ouvre `/?decharge=<jeton>` : le propriétaire, connecté, signe la décharge depuis son téléphone.

- Documentation interactive : http://127.0.0.1:8000/api/v1/docs/
- Spécification OpenAPI pour le frontend : `PYTHONUTF8=1 python manage.py generate_swagger -f json -o openapi.json` (`PYTHONUTF8=1` est nécessaire sous Windows pour un fichier en UTF-8).
- En développement, les SMS (codes OTP, notifications) s'affichent dans la console du serveur, numéro et codes masqués
  (`+225 07••••••44`, `RET-••••••`). Pour recevoir le code de connexion, mettre `EXPOSE_OTP=True` (ignoré si `DEBUG=False`).
- Les SMS de notification partent par la file d'envoi (`EnvoiSMS`), traitée chaque minute par `lancer_taches` : sans ce
  processus, aucune notification SMS ne part. Seuls les codes (connexion, retrait vers un autre numéro) sont envoyés pendant la requête.
- **MySQL** : `pip install mysqlclient`, puis `DB_ENGINE=mysql` et les variables `DB_*` dans `.env`.
- **Agents de police** : dans l'admin, créer le compte (téléphone) puis le profil « Agent » (matricule, grade, poste) avec un mot de passe provisoire. L'agent se connecte au guichet (`/commissariat`) avec son matricule et ce mot de passe, qu'il doit changer à la première connexion ; sans SMS. Après 5 essais faux de suite, le matricule est bloqué 15 minutes (action « Débloquer la connexion » dans l'admin). Seule cette connexion ouvre le guichet : une session ouverte par SMS avec le téléphone de l'agent reste une session client.
- **Production** : `DEBUG=False` exige `SECRET_KEY`, `PAIEMENT_MODE=jeko` avec `JEKO_API_KEY`, `JEKO_API_KEY_ID`,
  `JEKO_STORE_ID`, `JEKO_WEBHOOK_SECRET` et `SITE_URL` en HTTPS, `REDIS_URL`, `CHIFFREMENT_CLES`, `NUM_PROXIES`
  (0 permis s'il est donné) et `ADMIN_URL` (différent de `admin/`), et refuse `SMS_BACKEND=console`.
  Toutes les variables sont décrites dans `backend/.env.example`.

---

## 3. API

Toutes les routes sont préfixées par `/api/v1/`. Authentification : en-tête `Authorization: Bearer <access>`.

**Erreurs** : toujours au même format, en français :
- `{"erreur": "message"}` ;
- pour une saisie invalide, `{"erreur": "message du premier champ", "champs": {"champ": ["message"]}}`.

Le frontend affiche `erreur`, et place `champs` sous les champs du formulaire.

| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| POST | `compte/otp/envoyer/` | public | Envoie un code OTP (`telephone`, `parcours` : `connexion` par défaut, ou `inscription`). Connexion sans compte : 404 ; inscription d'un numéro déjà inscrit : 409 ; aucun SMS dans ces deux cas |
| POST | `compte/otp/verifier/` | public | Vérifie le code (même `parcours`), crée le compte sur le parcours d'inscription uniquement, renvoie `access` + `refresh` et rattache les déclarations faites sans compte (`declarations_rattachees`) |
| POST | `compte/token/refresh/` | public | Nouveau jeton d'accès |
| POST | `compte/deconnexion/` | connecté | Révoque le jeton `refresh` |
| GET, PATCH | `compte/profil/` | connecté | Profil de l'utilisateur connecté, avec `cgu_version`, `cgu_acceptees_le` (dernier accord) et `cgu_version_courante`. Changer nom, prénom ou photo d'identité annule `identite_verifiee` |
| DELETE | `compte/profil/` | connecté | Supprime le compte (anonymisé, historique financier gardé) : 400 si dossier en cours, retrait demandé ou solde non nul, sinon 204 |
| POST | `compte/consentement/` | connecté | Accord aux conditions : `version` (doit valoir `CGU_VERSION`) → 201 |
| GET | `sante/` | public | `statut` (ok ou degrade), `base`, `taches` (`derniere_execution`, `en_retard`) : 200 ou 503 |
| GET | `document/types/` | public | Types de documents et grille tarifaire (`libelle`, `montant_recompense`, `montant_inventeur`, `part_police`, `commission_klata`, `part_klata_brute`) |
| POST | `document/pertes/` | public | Déclare une perte ; sans compte, `telephone_contact` est obligatoire, sans pièce d'identité, et la déclaration n'est active qu'après vérification du numéro par OTP |
| GET, PATCH, DELETE | `document/pertes/` | connecté | Déclarations de perte de l'utilisateur |
| POST | `document/pertes/rechercher/` | public | Pièces trouvées correspondantes (nom complet obligatoire, numéro facultatif). Sans connexion : `id` et type, correspondance exacte seulement ; connecté : aussi date, lieu et recherche approchante |
| GET | `document/pertes/correspondances/` | connecté | Pièces trouvées, encore disponibles, qui correspondent à mes pertes en recherche (sans nom ni numéro), avec la perte à utiliser pour réclamer |
| CRUD | `document/decouvertes/` | connecté | Déclarations de découverte de l'utilisateur |
| GET, POST | `transaction/paiements/` | connecté | Frais d'annonce (100 FCFA) d'un groupe de découvertes |
| POST | `transaction/paiements/{id}/initier_paiement/` | connecté | Lien de paiement (`moyen` : wave, orange, mtn, moov, djamo) |
| POST | `transaction/verifier-paiement/` | connecté (payeur) | Au retour sur le site : statut réel du paiement, relu chez Jèko |
| GET | `transaction/transactions/` | parties + admin | Dossiers où l'utilisateur est perdant ou inventeur |
| POST | `transaction/transactions/reclamer/` | connecté | « C'est ma pièce » : `decouverte` + `declaration_perte` ou les infos de perte |
| POST | `transaction/transactions/{id}/accorder_acces/`, `refuser_acces/` | inventeur | Répond à la demande d'accès |
| POST | `transaction/transactions/{id}/annuler/` | perdant | Retire une demande, ou un accès accordé pas encore payé (la pièce redevient réclamable) |
| POST | `transaction/transactions/{id}/initier_sequestre/` | perdant | Lien de paiement de la récompense (après accord) |
| POST | `transaction/transactions/{id}/planifier_depot/` | inventeur | Rendez-vous de dépôt : `commissariat`, `date`, `heure` |
| GET | `transaction/transactions/creneaux/` | connecté | Créneaux de dépôt (semaine, week-end) |
| POST | `transaction/transactions/{id}/rembourser/` | admin | Rembourse le perdant tant que la pièce n'est pas déposée ; après dépôt, `forcer=true` (dépôt frauduleux) place le dépôt en litige |
| POST | `transaction/webhook/jeko/` | Jèko | Notification de paiement signée (`Jeko-Signature`) ; le statut est relu chez Jèko |
| POST | `transaction/webhook/genius_pay/` | tests | Notification simulée à jeton partagé (503 sans `GENIUS_PAY_WEBHOOK_TOKEN`) |
| GET, POST | `transaction/packs/` | perdant | Pack multi-documents : `dossiers` (au moins 3 pièces trouvées par la même personne) |
| POST | `document/pertes/suivi/` | public | Suivi sans compte : `reference` (PER-XXXXXX) et `telephone` ; renvoie le statut et le nombre de pièces correspondantes |
| GET | `supervision/` | équipe KLATA | Indicateurs, postes, dossiers en retard, points à traiter |
| GET, POST | `commissariat/inventaires/` | agent | Inventaire du coffre : `presents` (dépôts présents), pièces manquantes signalées |
| GET | `transaction/packs/tarif/` | public | Grille du pack : prix, parts de l'inventeur, de la police et de KLATA (net et brute) |
| GET | `transaction/packs/propositions/` | perdant | Packs possibles calculés par le serveur (dossiers à regrouper, prix du pack, total au tarif unitaire), sans révéler qui a trouvé les pièces |
| POST | `transaction/packs/{id}/payer/`, `dissoudre/` | perdant | Paiement unique du pack (15 000 FCFA) ; retour au tarif unitaire |
| GET | `transaction/portefeuille/` | connecté | Solde : `disponible`, `a_venir`, `total_gagne`, `total_retire`, `retrait_minimum` |
| GET, POST | `transaction/retraits/` | connecté | Demandes de retrait Mobile Money (`montant`, `operateur` : wave, orange ou mtn, `telephone`, `code` si `telephone` n'est pas celui du compte) |
| POST | `transaction/retraits/code/` | connecté | Envoie par SMS, au téléphone du compte, le code qui autorise un retrait vers un autre numéro |
| GET | `temoignages/`, `temoignages/statistiques/` | public | Témoignages publiés (nom abrégé), note moyenne |
| POST | `temoignages/` | parties | Avis sur un dossier terminé : `dossier`, `note` (1 à 5), `texte` |
| GET | `notification/`, `notification/non_lues/` | connecté | Notifications de l'utilisateur |
| POST | `notification/{id}/marquer_lu/`, `notification/tout_marquer_lu/` | connecté | Marquer comme lu |
| GET | `commissariat/postes/` | public | Postes des villes où KLATA fonctionne. Filtres `?ville=`, `?commune=`, `?ouverts=1` ; `?proche=lat,lon` trie par distance (`distance_km`) |
| GET | `localisation/villes/` | public | Les 172 villes de Côte d'Ivoire (`?disponible=1` : villes ouvertes) |
| GET | `localisation/villes/{id ou slug}/` | public | Détail d'une ville avec ses communes |
| GET | `commissariat/moi/` | agent | Profil de l'agent et son poste |
| GET | `commissariat/dossiers/{code}/` | agent | Dossier retrouvé par code DEP ou RET (sans le code de retrait) |
| GET, POST | `commissariat/depots/` | agent | Registre du poste (`?statut=en_garde`) ; enregistrer un dépôt |
| POST | `commissariat/reclamations/` | agent | Restitution : ouvre la réclamation avec le code RET |
| POST | `commissariat/reclamations/{id}/valider/` | agent | Identité vérifiée : renvoie le jeton du QR de décharge |
| GET | `commissariat/reclamations/{id}/statut/` | agent | La décharge est-elle signée ? |
| POST | `commissariat/reclamations/{id}/confirmer-scan/` | agent | Remise de la pièce et libération de la récompense |
| POST | `commissariat/decharges/signer/` | propriétaire | Signe la décharge en scannant le QR (`jeton`) |
| GET, POST, PATCH | `commissariat/alertes/`, `alertes/{id}/localiser/` | agent | Alertes urgentes |

`type_document` accepte l'id, l'identifiant frontend (`cni`, `passport`, `license`, `bank-card`, `attestation`, `carte-grise`) ou le code (`CNI`, `CARTE_GRISE`).
Les listes sont paginées (`count`, `next`, `previous`, `results`, 20 éléments par page), sauf les données de référence (types, postes, villes), renvoyées en entier.

---

## 4. Règles métier

**Déclaration sans compte** : une perte peut être déclarée avec un simple numéro (`telephone_contact`), sans pièce d'identité. Elle ne sert à rien (ni rapprochement, ni SMS) tant que ce numéro n'est pas vérifié : le frontend enchaîne donc avec `otp/envoyer` puis `otp/verifier`, qui rattache la déclaration au compte. Le rôle « perdant » ou « inventeur » appartient au dossier, pas au compte.

**Frais d'annonce** : une pièce trouvée n'est publiée (recherche, rapprochement, réclamation) qu'une fois ses 100 FCFA payés (`FRAIS_DECLARATION_OBLIGATOIRES`).

**Alertes de correspondance** (`document/matching.py`), après chaque nouvelle déclaration, après le paiement des frais d'annonce, et quand une pièce ou une perte redevient disponible (dossier abandonné ou expiré) :
- même type de document, déclarants différents ;
- si les deux numéros sont renseignés, ils doivent être identiques (espaces, tirets et casse ignorés) ;
- sinon, le nom complet doit être identique, quel que soit l'ordre des mots (au moins deux mots). Un nom partiel ne suffit jamais ;
- sans numéro des deux côtés, la date de naissance (inscrite sur la pièce trouvée, facultative) départage : différente, ce sont des homonymes et rien n'est envoyé ; identique, un nom proche malgré une petite faute suffit, avec une alerte « à vérifier » ;
- le propriétaire est **prévenu** une seule fois par pièce : notification et SMS s'il a un compte, SMS au numéro de contact (avec sa référence PER-…) s'il a déclaré sans compte. Une pièce qu'il a déjà réclamée ne lui est plus signalée. Aucun dossier n'est créé automatiquement.

**Relance des frais d'annonce** : une pièce déclarée dont les 100 FCFA ne sont pas payés n'est pas publiée. La personne qui l'a trouvée est relancée une fois après `RELANCE_FRAIS_HEURES` (24 h), avec un message plus pressant si une perte correspondante existe.

**Dossier de restitution** (`transaction/services.py`) :

1. Le propriétaire réclame la pièce (`reclamer`) avec sa déclaration de perte ou ses informations (nom complet, naissance, date, lieu et circonstances de la perte). Limites :
   - au plus 5 demandes sans réponse à la fois, et 5 demandes par 24 h ;
   - une seule demande par pièce, même annulée ou refusée ;
   - une déclaration de perte ne sert qu'à un dossier actif à la fois.

   Le SMS envoyé à celui qui a trouvé la pièce a un texte fixe, sans contenu saisi par le demandeur.
2. La personne qui a trouvé la pièce compare ces informations et **accorde ou refuse l'accès**, sous 48 h : relance à 24 h, puis la demande est annulée et la perte repart en recherche (`RELANCE_ACCES_HEURES`, `DELAI_REPONSE_ACCES_HEURES`). Avant l'accord, le demandeur ne voit ni la photo ni le numéro de la pièce. Accorder réserve la pièce et refuse automatiquement les autres demandes.
3. Le propriétaire paie (`initier_sequestre`, avec un `pourboire` facultatif de 0 à 5 000 FCFA, ajouté à la récompense et versé en entier à l'inventeur, sans commission) dans les 72 h après l'accord, sinon la pièce redevient réclamable. Il peut aussi se retirer avant de payer. Le paiement passe par Jèko (opérateur choisi par le payeur) : le webhook signé, le retour du payeur sur le site et une relecture toutes les 5 minutes (`lancer_taches`) relisent le statut et le montant chez Jèko, seule source de vérité.
   - Toutes les références de paiement sont conservées (`ReferencePaiement`) : un double clic réutilise le même lien, un paiement fait avec un ancien lien est reconnu, un succès arrivant après un échec est pris en compte, et un paiement en double est marqué « à rembourser ».
4. Le paiement crée le code de dépôt `DEP-XXXXXX` (montré à celui qui a trouvé la pièce), le code de retrait `RET-XXXXXX` (montré au propriétaire une fois la pièce déposée) et une échéance de 48 heures ouvrées (le week-end ne compte pas : paiement le vendredi à 14 h, échéance le mardi à 14 h). Celui qui a trouvé choisit un rendez-vous : poste ouvert, créneau de 08:00 à 17:00 (08:00 à 11:00 le week-end, seulement dans les postes ouverts ce jour-là), avant l'échéance.
5. **Dépôt au commissariat** : l'agent saisit le code DEP, vérifie l'identité du déposant et la pièce, note son état et la photographie (`photo`, preuve de l'état en cas de contestation ; exigée par le frontend, facultative dans l'API). Le poste enregistré est celui de l'agent connecté. Le propriétaire est prévenu avec son code RET.
6. **Restitution** dans le poste de garde : l'agent saisit le code RET (le code DEP est refusé), compare la pièce d'identité du propriétaire avec le dossier et génère un QR de décharge valable 10 minutes. Le propriétaire le signe **depuis son propre compte**, puis l'agent confirme : la pièce est remise et la récompense libérée automatiquement, sans visa.
7. **Délais** : `verifier_delais_depot` fait quatre choses :
   - elle expire les dossiers accordés et non payés ;
   - elle envoie un rappel 12 h avant l'échéance de dépôt ;
   - elle rembourse le propriétaire si la pièce n'est pas déposée à temps ;
   - elle rappelle au propriétaire que sa pièce l'attend au commissariat depuis 7 jours ;
   - elle relance puis annule les demandes d'accès sans réponse (voir 2) ;
   - elle clôt les annonces jamais réclamées après 180 jours (`DECOUVERTE_DUREE_MAX_JOURS`) et invite la personne à remettre la pièce à un commissariat ;
   - elle transfère à l'administration émettrice les pièces jamais retirées après 180 jours (`DEPOT_DUREE_MAX_JOURS`) : le dépôt passe « transférée » et la récompense est versée, la personne qui a trouvé la pièce ayant fait sa part.

   Une fois la pièce déposée, le remboursement n'est possible que par l'admin avec `forcer=true` (le dépôt passe en litige). Après restitution, il est impossible. Les jours fériés (table `JourFerie`) ne comptent pas dans le délai : les fêtes fixes et chrétiennes 2026 à 2030 sont chargées, et les fêtes musulmanes sont à saisir dans l'admin à leur annonce.
8. **Guichet** : avec un code DEP, l'agent voit le dossier à déposer, sans l'identité du propriétaire. Avec un code RET, seulement une pièce gardée dans son poste. Un dossier clos n'est plus consultable. Après 20 codes inconnus en une heure, l'agent est bloqué, et chaque consultation est journalisée.

Un paiement échoué peut être retenté. Le webhook est idempotent : une notification déjà traitée ou arrivée en retard ne change plus rien.

**OTP** : code à 6 chiffres généré par `secrets` et stocké sous forme d'empreinte (table `CodeOTP`). Il est valable 5 minutes, avec 5 essais au plus. Il faut 60 secondes entre deux envois. Par numéro, sur 24 h : 5 codes au plus, et blocage après 15 essais faux. Un plafond global limite le nombre de SMS par heure. Le compte n'est créé qu'à la première vérification réussie. La réponse est identique que le numéro existe ou non. `X-Forwarded-For` n'est pris en compte que derrière un proxy déclaré (`NUM_PROXIES`).

**Recherche tolérante** : sans résultat exact, et si le type de document est précisé, la recherche accepte une petite faute ou un autre ordre des mots (`RECHERCHE_SEUIL_APPROCHANT`, 0,85). Ces résultats portent `approchant: true` : le frontend demande de vérifier.

**Retraits** : il faut avoir envoyé sa pièce d'identité (recto et verso) pour demander un retrait, et KLATA doit l'avoir validée (admin « Comptes », action « Valider la pièce d'identité ») avant de le marquer payé. Changer son nom ou sa photo d'identité annule cette validation. Un retrait vers un autre numéro que celui du compte exige le code envoyé au téléphone du compte (`retraits/code/`, mêmes limites que les codes de connexion).

**Déclarations** : modifiables et supprimables seulement tant qu'aucune correspondance n'est en cours. La suppression est « douce » (`active=False`). Les images sont limitées à 5 Mo et stockées sous un nom aléatoire.

---

## 5. Correspondance des champs pour la connexion du frontend

| Frontend (`types.ts`) | Backend |
|---|---|
| `User.phone`, `city`, `isVerified` | `telephone`, `ville`, `is_verified` (plus de rôle sur le compte) |
| `User.fullName` | `first_name` + `last_name` (lecture : `nom_complet`) |
| Inscription `address`, `rectoPhoto`, `versoPhoto` | `adresse`, `piece_identite_recto`, `piece_identite_verso` |
| `documentTypeId` (`cni`, `passport`...) | `type_document` (accepte ces identifiants) |
| Perte `ownerName`, `documentNumber` | `nom_proprietaire`, `numero_document` |
| Perte `ownerBirthDate`, `ownerBirthPlace` | `date_naissance`, `lieu_naissance` |
| Perte `lostDate`, `lostPlace`, `description` | `date_perte`, `lieu_perte`, `description_perte` |
| Perte `ownerPhone` | `telephone_contact` |
| `extraField1` (nationalité, catégorie, banque) | `info_complementaire` |
| Découverte `ownerName`, `documentNumber` | `nom_sur_document`, `numero_document` |
| Découverte `foundDate`, `foundPlace`, `description` | `date_decouverte`, `lieu_decouverte`, `description` |
| Découverte `photoUrl` (recto/verso) | `photo_document`, `photo_document_verso` |
| Découverte `isFeePaid` | `frais_payes` |
| `MatchingTransaction.amountEscrowed`, `klataCommission`, `inventorReward` | `montant_recompense`, `commission_klata`, `montant_inventeur` |
| `matchScore` | `score_correspondance` |
| `Demande.inventeurCode` / `depositCode`, `perdantCode` / `retrievalCode` | `code_depot`, `code_retrait` |
| `Demande.plannedDepositStation`, `plannedDepositDate`, `plannedDepositTime` | `rendez_vous` (`commissariat`, `date`) |
| `Demande.depositDeadlineDate` | `date_limite_depot` |
| `Demande.isDeposited`, `commissariatName`, `commissariatAddress`, `depositedAt*` | `depot` (`statut`, `commissariat`, `adresse`, `date_depot`) |
| `stepOf(demande)` (1 à 4) | `etape` |
| `PoliceStation` (`stations.ts`, 6 postes fictifs) | `commissariat/postes/` (44 postes réels) : `code`, `libelle`, `commune`, `quartier`, `latitude`, `longitude` |
| `DepositRecord` (registre) | `commissariat/depots/` |
| `UrgentRequest` (alertes) | `commissariat/alertes/` (`gravite`, `statut` : `active` / `en_cours` / `localise`) |
| `Demande.status` pending / accepted / declined | `statut_acces` : `demande` / `accorde` / `refuse` |
| `Demande.accessGranted`, `accessRefused` | `statut_acces == 'accorde'`, `statut_acces == 'refuse'` |
| `Demande.foundDecId`, `loserPhone`, `inventeurPhone` | `declaration_decouverte`, `role` (perdant / inventeur) |
| `Demande.ownerBirthDate`, `lostDescription`... | `declaration_perte_detail` |
| `Demande.isPaid`, `isReleased` | `statut` : `en_sequestre` / `libere` |
| `paymentStatus` : Non payé / En séquestre / Libéré / Remboursé | `statut` : `en_attente` (ou `echoue`) / `en_sequestre` / `libere` / `rembourse` |

---

## 5 bis. Données de référence

**Villes** (`localisation/data/villes_ci.json`) : les 172 villes de Côte d'Ivoire (lieux `city` et `town` d'OpenStreetMap), avec district (14), région (31), coordonnées et population. Seule **Abidjan** a `service_disponible` en V1. Pour ouvrir une ville : cocher « Service KLATA disponible » dans l'admin, puis ajouter ses communes et ses commissariats.

**Communes d'Abidjan** (`localisation/data/communes_abidjan.json`) : les 10 communes et 3 sous-préfectures du district autonome (Anyama, Bingerville, Songon).

**Commissariats d'Abidjan** (`commissariat/data/commissariats_abidjan.json`) : 44 postes, du 1er au 42e arrondissement, plus Anyama et Bingerville.
- 43 ont des coordonnées. 38 viennent d'OpenStreetMap, recoupées avec l'annuaire officiel (annuaire.gouv.ci) et la presse.
- 5 sont marqués `position_verifiee = False` : 25e (Vridi), 33e (deux positions possibles), 40e (Angré Château), 41e (N'Dotré) et 42e (Gonzagueville, sans coordonnées). Ils sont à confirmer sur place.
- Songon n'est pas inclus : le commissariat était annoncé en construction en 2022, et son ouverture n'est pas confirmée.
- Chaque poste garde ses sources et remarques dans le fichier.
- Par défaut, tous les postes acceptent les dépôts en semaine et aucun ne les accepte le week-end. Les horaires ne sont pas renseignés. Ces réglages se font dans l'admin, selon les accords avec chaque poste.

Données OpenStreetMap : © contributeurs OpenStreetMap, licence ODbL (mention à afficher dans l'application si les cartes ou positions sont montrées).

---

## 6. Limites restantes

- **Jèko** : encaissements branchés ; versements (retraits, reversement police, remboursements) encore manuels. Jèko n'a pas d'environnement de test : chaque essai est un vrai paiement.
- **Africa's Talking** : implémenté mais non testé avec de vrais identifiants.
- **Notifications Push (Firebase)** : non branchées ; les notifications sont enregistrées et envoyées par SMS.
- **Retraits Mobile Money** : les demandes sont traitées à la main dans l'admin (« Retraits » : marquer payé ou rejeter) en attendant l'API de versement.
- **OCR** : reporté, voir `docs/A_FAIRE_AVANT_PRODUCTION.md`.
- **Pack multi-documents** : chaque pièce a ses propres codes DEP et RET. Un code unique par pack serait plus simple au guichet.
- **Commande planifiée** : `verifier_delais_depot` doit être lancée régulièrement (cron ou Planificateur de tâches Windows), sinon ni rappel ni remboursement automatique.
- **Fichiers téléversés** : servis par Django en développement uniquement. En production, il faudra un stockage privé : les pièces d'identité ne doivent pas être publiques.

---

## 7. Structure du backend

```
backend/
├── manage.py
├── requirements.txt
├── .env.example
├── klata/            # Projet (settings, urls, wsgi, asgi)
├── api/              # Point de montage des URLs (/api/v1/)
├── base/             # StandardModel, utilitaires, SMS, gestion d'erreurs
├── compte/           # Utilisateur (téléphone), OTP, JWT, profil
├── document/         # Types de documents, pertes, découvertes, rapprochement
├── transaction/      # Dossiers, séquestre, pack, portefeuille, retraits, paiements Jèko
├── notification/     # Notifications (enregistrement + SMS)
├── commissariat/     # Postes, agents, registre des dépôts, restitution, alertes
├── localisation/     # Villes de Côte d'Ivoire, communes d'Abidjan, jours fériés
├── temoignage/       # Témoignages et notes
└── tests/            # unit / feature / smoke / support
```

---

## Annexe

L'inventaire des champs du frontend réalisé avant la stabilisation du backend est conservé dans l'historique git
(commit `6652bb0`). La correspondance à jour est dans la section 5.
