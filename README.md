# KLATA — Plateforme de récupération de documents perdus

> **État du backend** — démarrage, API, règles métier, correspondance avec le frontend et limites restantes.
> Le backend a été stabilisé en septembre 2026 et suit le circuit du frontend (demande d'accès, déclaration sans compte, remise au commissariat). Les 15 points de l'audit de septembre 2026 sont corrigés : il démarre, ses migrations sont à jour et 181 tests passent.
> Prochaine étape : connecter le frontend (voir section 5 et l'annexe).

---

## 1. Vue d'ensemble du projet

| Élément | Technologie |
|---|---|
| Backend | Django 6.0.7 + Django REST Framework 3.17.1 (Python 3.12 ou plus récent) |
| Auth | OTP par SMS + JWT (SimpleJWT, rotation et liste noire des jetons) |
| SMS | `console` (logs) en développement, Africa's Talking en production |
| Paiement | Genius Pay : mode `simulation` uniquement (intégration `live` à faire) |
| Base de données | SQLite par défaut, MySQL via `DB_ENGINE=mysql` |
| Documentation API | Swagger sur `/api/docs/` (activé si `DEBUG=True`) |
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
python manage.py migrate          # crée aussi les 4 types de documents et leurs tarifs
python manage.py createsuperuser  # identifiant = téléphone au format +225XXXXXXXXXX
python manage.py runserver
python manage.py test             # 181 tests
python manage.py verifier_delais_depot  # à planifier toutes les 15 min (rappels et remboursements)
```

- Documentation interactive : http://127.0.0.1:8000/api/docs/
- En développement, les SMS (codes OTP, notifications) s'affichent dans la console du serveur.
  Pour recevoir le code dans la réponse de l'API, mettre `EXPOSE_OTP=True` (ignoré si `DEBUG=False`).
- **MySQL** : `pip install mysqlclient`, puis `DB_ENGINE=mysql` et les variables `DB_*` dans `.env`.
- **Agents de police** : dans l'admin, créer le compte (téléphone) puis le profil « Agent » (matricule, grade, poste). L'agent se connecte ensuite par SMS comme tout le monde.
- **Production** : `DEBUG=False` exige `SECRET_KEY` et `GENIUS_PAY_WEBHOOK_TOKEN`, et refuse `GENIUS_PAY_MODE=simulation`.

---

## 3. API

Toutes les routes sont préfixées par `/api/`. Authentification : en-tête `Authorization: Bearer <access>`.

| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| POST | `compte/otp/envoyer/` | public | Envoie un code OTP (`telephone` ; `type_compte` facultatif) |
| POST | `compte/otp/verifier/` | public | Vérifie le code, renvoie `access` + `refresh` et rattache les déclarations faites sans compte (`declarations_rattachees`) |
| POST | `compte/token/refresh/` | public | Nouveau jeton d'accès |
| POST | `compte/deconnexion/` | connecté | Révoque le jeton `refresh` |
| GET, PATCH | `compte/profil/` | connecté | Profil de l'utilisateur connecté |
| GET | `document/types/` | public | Types de documents et grille tarifaire |
| POST | `document/pertes/` | public | Déclare une perte ; sans compte, `telephone_contact` est obligatoire, sans pièce d'identité, et la déclaration n'est active qu'après vérification du numéro par OTP |
| GET, PATCH, DELETE | `document/pertes/` | connecté | Déclarations de perte de l'utilisateur |
| POST | `document/pertes/rechercher/` | public | Pièces trouvées correspondantes (nom complet obligatoire, numéro facultatif) : `id`, type, date et lieu |
| CRUD | `document/decouvertes/` | connecté | Déclarations de découverte de l'utilisateur |
| GET, POST | `transaction/paiements/` | connecté | Frais d'annonce (100 FCFA) d'un groupe de découvertes |
| POST | `transaction/paiements/{id}/initier_paiement/` | connecté | Lien de paiement Genius Pay |
| GET | `transaction/transactions/` | parties + admin | Dossiers où l'utilisateur est perdant ou inventeur |
| POST | `transaction/transactions/reclamer/` | connecté | « C'est ma pièce » : `decouverte` + `declaration_perte` ou les infos de perte |
| POST | `transaction/transactions/{id}/accorder_acces/`, `refuser_acces/` | inventeur | Répond à la demande d'accès |
| POST | `transaction/transactions/{id}/annuler/` | perdant | Retire une demande, ou un accès accordé pas encore payé (la pièce redevient réclamable) |
| POST | `transaction/transactions/{id}/initier_sequestre/` | perdant | Lien de paiement de la récompense (après accord) |
| POST | `transaction/transactions/{id}/planifier_depot/` | inventeur | Rendez-vous de dépôt : `commissariat`, `date`, `heure` |
| GET | `transaction/transactions/creneaux/` | connecté | Créneaux de dépôt (semaine, week-end) |
| POST | `transaction/transactions/{id}/rembourser/` | admin | Rembourse le perdant tant que la pièce n'est pas déposée ; après dépôt, `forcer=true` (dépôt frauduleux) place le dépôt en litige |
| POST | `transaction/webhook/genius_pay/` | Genius Pay | Notification de paiement (jeton obligatoire) |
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

`type_document` accepte l'id, l'identifiant frontend (`cni`, `passport`, `license`, `bank-card`) ou le code (`CNI`).
Les listes sont paginées (`count`, `next`, `previous`, `results`, 20 éléments par page).

---

## 4. Règles métier

**Déclaration sans compte** : une perte peut être déclarée avec un simple numéro (`telephone_contact`), sans pièce d'identité. Elle ne sert à rien (ni rapprochement, ni SMS) tant que ce numéro n'est pas vérifié : le frontend enchaîne donc avec `otp/envoyer` puis `otp/verifier`, qui rattache la déclaration au compte. Le rôle « perdant » ou « inventeur » appartient au dossier, pas au compte.

**Frais d'annonce** : une pièce trouvée n'est publiée (recherche, rapprochement, réclamation) qu'une fois ses 100 FCFA payés (`FRAIS_DECLARATION_OBLIGATOIRES`).

**Alertes de correspondance** (`document/matching.py`), après chaque nouvelle déclaration :
- même type de document, déclarants différents ;
- si les deux numéros sont renseignés, ils doivent être identiques (espaces, tirets et casse ignorés) ;
- sinon, le nom complet doit être identique, quel que soit l'ordre des mots (au moins deux mots). Un nom partiel ne suffit jamais ;
- le propriétaire est **prévenu** (notification, ou SMS s'il n'a pas de compte), une seule fois par pièce. Aucun dossier n'est créé automatiquement.

**Dossier de restitution** (`transaction/services.py`) :

1. Le propriétaire réclame la pièce (`reclamer`) avec sa déclaration de perte ou ses informations (nom complet, naissance, date, lieu et circonstances de la perte). Limites :
   - au plus 5 demandes sans réponse à la fois, et 5 demandes par 24 h ;
   - une seule demande par pièce, même annulée ou refusée ;
   - une déclaration de perte ne sert qu'à un dossier actif à la fois.

   Le SMS envoyé à celui qui a trouvé la pièce a un texte fixe, sans contenu saisi par le demandeur.
2. La personne qui a trouvé la pièce compare ces informations et **accorde ou refuse l'accès**. Avant l'accord, le demandeur ne voit ni la photo ni le numéro de la pièce. Accorder réserve la pièce et refuse automatiquement les autres demandes.
3. Le propriétaire paie (`initier_sequestre`) dans les 72 h après l'accord, sinon la pièce redevient réclamable. Il peut aussi se retirer avant de payer. Genius Pay confirme ensuite le paiement par le webhook, qui vérifie le jeton et le montant.
   - Toutes les références de paiement sont conservées (`ReferencePaiement`) : un double clic réutilise le même lien, un paiement fait avec un ancien lien est reconnu, un succès arrivant après un échec est pris en compte, et un paiement en double est marqué « à rembourser ».
4. Le paiement crée le code de dépôt `DEP-XXXXXX` (montré à celui qui a trouvé la pièce), le code de retrait `RET-XXXXXX` (montré au propriétaire une fois la pièce déposée) et une échéance de 48 heures ouvrées (le week-end ne compte pas : paiement le vendredi à 14 h, échéance le mardi à 14 h). Celui qui a trouvé choisit un rendez-vous : poste ouvert, créneau de 08:00 à 17:00 (08:00 à 11:00 le week-end, seulement dans les postes ouverts ce jour-là), avant l'échéance.
5. **Dépôt au commissariat** : l'agent saisit le code DEP, vérifie l'identité du déposant et la pièce, et note son état. Le poste enregistré est celui de l'agent connecté. Le propriétaire est prévenu avec son code RET.
6. **Restitution** dans le poste de garde : l'agent saisit le code RET (le code DEP est refusé), compare la pièce d'identité du propriétaire avec le dossier et génère un QR de décharge valable 10 minutes. Le propriétaire le signe **depuis son propre compte**, puis l'agent confirme : la pièce est remise et la récompense libérée automatiquement, sans visa.
7. **Délais** : `verifier_delais_depot` fait quatre choses :
   - elle expire les dossiers accordés et non payés ;
   - elle envoie un rappel 12 h avant l'échéance de dépôt ;
   - elle rembourse le propriétaire si la pièce n'est pas déposée à temps ;
   - elle rappelle au propriétaire que sa pièce l'attend au commissariat depuis 7 jours.

   Une fois la pièce déposée, le remboursement n'est possible que par l'admin avec `forcer=true` (le dépôt passe en litige). Après restitution, il est impossible. Les jours fériés (table `JourFerie`) ne comptent pas dans le délai : les fêtes fixes et chrétiennes 2026 à 2030 sont chargées, et les fêtes musulmanes sont à saisir dans l'admin à leur annonce.
8. **Guichet** : avec un code DEP, l'agent voit le dossier à déposer, sans l'identité du propriétaire. Avec un code RET, seulement une pièce gardée dans son poste. Un dossier clos n'est plus consultable. Après 20 codes inconnus en une heure, l'agent est bloqué, et chaque consultation est journalisée.

Un paiement échoué peut être retenté. Le webhook est idempotent : une notification déjà traitée ou arrivée en retard ne change plus rien.

**OTP** : code à 6 chiffres généré par `secrets` et stocké sous forme d'empreinte (table `CodeOTP`). Il est valable 5 minutes, avec 5 essais au plus. Il faut 60 secondes entre deux envois. Par numéro, sur 24 h : 5 codes au plus, et blocage après 15 essais faux. Un plafond global limite le nombre de SMS par heure. Le compte n'est créé qu'à la première vérification réussie. La réponse est identique que le numéro existe ou non. `X-Forwarded-For` n'est pris en compte que derrière un proxy déclaré (`NUM_PROXIES`).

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

- **Genius Pay `live`** : non implémenté (clés et documentation officielle nécessaires). Le démarrage en production est bloqué tant que ce n'est pas fait.
- **Africa's Talking** : implémenté mais non testé avec de vrais identifiants.
- **Notifications Push (Firebase)** : non branchées ; les notifications sont enregistrées et envoyées par SMS.
- **Fonctionnalités du frontend absentes du backend** : témoignages et notes, retraits Mobile Money (portefeuille), tarif dégressif pour plusieurs documents (voir l'annexe).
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
├── api/              # Point de montage des URLs (/api/)
├── base/             # StandardModel, utilitaires, SMS, gestion d'erreurs
├── compte/           # Utilisateur (téléphone), OTP, JWT, profil
├── document/         # Types de documents, pertes, découvertes, rapprochement
├── transaction/      # Frais d'annonce, séquestre, webhook et passerelle Genius Pay
├── notification/     # Notifications (enregistrement + SMS)
├── commissariat/     # Postes, agents, registre des dépôts, restitution, alertes
├── localisation/     # Villes de Côte d'Ivoire et communes d'Abidjan
└── tests/            # unit / feature / smoke / support
```

---

## Annexe — Inventaire des champs du frontend

> Inventaire réalisé avant la stabilisation du backend. Les colonnes « Backend actuel » ci-dessous décrivent l'**ancien** état ; la correspondance à jour est dans la section 5.

> **Objectif** : le frontend (`frontend/`) est la **source de vérité métier**. Le backend doit fournir exactement les champs que le frontend consomme. Voici l'inventaire complet des champs utilisés, par écran, pour guider la correction des modèles Django.

### 7.1 Écart global frontend ↔ backend

Le frontend est **beaucoup plus riche** que le backend actuel. Il gère des concepts que le backend n'a pas du tout :
- **Commissariat** (dépôt physique, code de dépôt, restitution, QR code, agent) — **aucune app Django**.
- **Demande de correspondance** (`Demande`) — le backend n'a pas ce modèle (il a `Transaction`).
- **Témoignages** (`Testimonial`) — **aucun modèle**.
- **Alertes urgentes** (agent) — **aucun modèle**.
- **QR code / codes de restitution** — **aucun champ**.
- **Paiement Mobile Money** (Wave, Orange, MTN) — le backend ne gère que Genius Pay.

### 7.2 Champs par écran (source : `frontend/src/types.ts` + composants)

#### A. Utilisateur / Compte (`User`, `OTPAuthModal.tsx`)
| Champ frontend | Type | Backend actuel |
|---|---|---|
| `phone` | string | `telephone` ✅ (mais le frontend attend `phone`) |
| `role` | `INVENTEUR`/`PERDANT` | `type_compte` ✅ |
| `fullName` | string | `first_name` + `last_name` (à concaténer) |
| `city` | string | `ville` ✅ |
| `address` | string | `adresse` ✅ (dans le modèle, pas migré) |
| `avatarUrl` | string | `photo_profil` ❌ (supprimé du modèle) |
| `isVerified` | bool | `is_verified` ✅ |
| **Inscription** : `firstName`, `lastName`, `city`, `address`, `rectoPhoto`, `versoPhoto` | | `piece_identite_recto`/`verso` ✅ (dans le modèle, pas migré) |

#### B. Déclaration de perte (`DeclarationPerte`, `DeclarationForm.tsx`)
| Champ frontend | Backend actuel |
|---|---|
| `ownerName` | `nom_proprietaire` ✅ |
| `ownerBirthDate` | `date_naissance` ❌ (retiré du modèle) |
| `ownerBirthPlace` | `lieu_naissance` ❌ (retiré du modèle) |
| `documentNumber` | `numero_document` ✅ |
| `lostDate` | `date_perte` ✅ |
| `lostPlace` | `lieu_perte` ✅ |
| `description` | `description_perte` ✅ |
| `status` | `statut` ✅ |
| **Champs par type de doc** : `extraField1` (nationalité passeport / catégorie permis / banque carte) | `categorie_permis` ✅ (partiel) — manque nationalité, banque, 4 derniers chiffres |
| **Photos** : `filePreviewRecto`/`filePreviewVerso` | `piece_identite_recto`/`verso` ✅ |

#### C. Déclaration de découverte (`DeclarationDecouverte`, `DeclarationForm.tsx`, `InventorDashboard.tsx`)
| Champ frontend | Backend actuel |
|---|---|
| `ownerName` | `nom_sur_document` ❌ (retiré du modèle) |
| `documentNumber` | `numero_document` ❌ (retiré du modèle) |
| `foundDate` | `date_decouverte` ✅ |
| `foundPlace` | `lieu_decouverte` ✅ |
| `photoUrl` | `photo_document` ❌ (retiré du modèle) |
| `isFeePaid` (100 FCFA) | `PaiementDeclaration` ✅ (modèle séparé) |
| `status` | `statut` ✅ |
| **Photos recto/verso** | `piece_identite_recto`/`verso` ✅ |
| **Champs par type** : `nationality`, `categories`, `bankName`, `lastFourDigits` | manquants |

#### D. Demande de correspondance (`Demande` — **modèle à créer**)
Le frontend utilise un objet `Demande` très riche, **inexistant dans le backend** :
- `foundDecId`, `docName`, `ownerName`, `lostPlace`, `lostDate`, `loserPhone`
- `ownerBirthDate`, `ownerBirthPlace`
- `status` (`pending`/`accepted`/`declined`)
- `isPaid`, `isConfirmedByLoser`, `isConfirmedByInventeur`
- `commissariatName`, `commissariatAddress`
- `depositCode`, `retrievalCode`, `inventeurCode`, `perdantCode`
- `isDeposited`, `isReleased`, `releasedAt`
- `inventeurPaidAmount`, `klataFeeAmount`
- `depositedAtDate`, `depositedAtTime`, `depositedAtDay`
- `depositDeadlineDate`, `depositDeadlineDay`
- `receiptImage`
- `isCancelled`, `cancelledAt`
- `isReviewedByInventeur`, `isReviewedByLoser`
- `inventeurTestimonial`, `loserTestimonial`, `inventeurRating`, `loserRating`
- `isApprovedByCommissioner`, `commissionerVisaTime`, `commissionerNotes`
- `validatedByAgentName`, `agentSignatureText`
- `releasedAtDate`, `releasedAtTime`
- `policeQrToken`, `isCommissariatValidated`

#### E. Transaction / séquestre (`MatchingTransaction`, `TransactionHistory.tsx`)
| Champ frontend | Backend actuel |
|---|---|
| `amountEscrowed` | `montant_recompense` ✅ |
| `klataCommission` | `commission_klata` ✅ |
| `inventorReward` | `montant_inventeur` ✅ |
| `paymentStatus` | `statut` ✅ |
| `restitutionCode` (6 chiffres) | ❌ manquant |
| `isConfirmedByPerdant` | ❌ manquant |
| `isConfirmedByInventeur` | ❌ manquant |
| `matchScore` | ❌ manquant |

#### F. Commissariat / Dépôt (`DepotForm.tsx`, `ReclamationForm.tsx`, `AgentValidationPanel.tsx`, `CommissariatLogin.tsx`) — **app à créer**
- **Dépôt** : `document_id`, `commissariat_id`, `description`, `docName`, `ownerName`, `foundPlace`, `declarationLink` → retourne `code_depot`
- **Réclamation** : `code_depot` → retourne `commissariat` (nom, adresse, téléphone, horaires), `document`, `statut`
- **Validation** : `code_depot` → `qr_code_token`, `qr_code_image_url`
- **Agent login** : `matricule`, `name`, `grade`, `station`, `pin`

#### G. Alertes urgentes (`AgentDashboard.tsx`) — **modèle à créer**
- `newAlertDoc`, `newAlertOwner`, `newAlertReason`, `newAlertPlace`, `newAlertSeverity` (CRITIQUE/HAUTE/MOYENNE)

#### H. Témoignages (`Testimonial`, `TestimonialForm.tsx`) — **modèle à créer**
- `name`, `role` (PROPRIÉTAIRE/INVENTEUR), `documentName`, `content`, `rating`, `date`, `avatarUrl`

#### I. Recherche publique (`TrackingView.tsx`, `Hero.tsx`)
- Recherche par **nom** (`ownerName`) → retourne pertes + découvertes
- Le backend a une action `rechercher` sur `DeclarationPerteViewSet` mais elle filtre sur `nom_sur_document` (inexistant) et ne cherche que les découvertes.

### 7.3 Tarification (source : `data.ts`, `PricingGrid.tsx`)
Le frontend applique une **tarification dégressive** que le backend ne gère pas :
- **Document unique** : CNI 5000/500/4500, Passeport 10000/1000/9000, Permis 7000/700/6300, Carte 10000/1000/9000 (récompense/commission/part inventeur).
- **Plusieurs documents** : tarifs réduits (CNI 3000/300/2700, etc.).
- **Frais d'annonce inventeur** : 100 FCFA (forfaitaire, couvre un groupe).
- Le backend a `montant_recompense`/`commission_klata`/`montant_inventeur` sur `TypeDocument`, mais **pas** la logique de tarif dégressif ni le calcul dynamique.

### 7.4 Paiement (source : `LoserDashboard.tsx`, `InventorDashboard.tsx`)
- **Mobile Money** : opérateur (`wave`/`orange`/`mtn`/`card`), numéro de facturation, nom.
- **Séquestre** : le perdant paie la récompense ; l'inventeur reçoit sa part.
- Le backend ne gère que Genius Pay (simulé) et n'a pas les opérateurs Mobile Money.

### 7.5 Recommandation — modèles backend à créer/corriger
1. ✅ *Fait* — **`Compte`** : restaurer `photo_profil` (ou renommer `avatarUrl`), garder `adresse` + `piece_identite_*`, ajouter `first_name`/`last_name` (déjà dans AbstractUser).
2. ✅ *Fait* — **`DeclarationDecouverte`** : **restaurer** `numero_document`, `nom_sur_document`, `photo_document` (le frontend et les tests les utilisent).
3. ✅ *Fait* — **`DeclarationPerte`** : `date_naissance` et `lieu_naissance` restaurés (`taille_approx` abandonné).
4. **Créer `Demande`** (ou enrichir `Transaction`) avec tous les champs de la section 7.2.D.
5. **Créer les apps `commissariat`** (dépôt, réclamation, restitution, QR code, agent) et **`temoignage`**.
6. **Créer `AlerteUrgente`** pour le tableau de bord agent.
7. ✅ *Fait* (`code_restitution`, `confirme_par_*`, `score_correspondance`) — **Ajouter les champs de restitution** à `Transaction` : `restitution_code`, `is_confirmed_by_perdant`, `is_confirmed_by_inventeur`, `match_score`.
8. **Ajouter la tarification dégressive** (ou la calculer côté backend selon le nombre de documents).

> **Conclusion (avant stabilisation)** : le backend était une **ébauche** du flux de matching + séquestre. Le frontend, lui, couvre **tout le cycle de vie** (déclaration → matching → demande → paiement → dépôt commissariat → restitution → témoignage). Pour que les deux correspondent, il faut **aligner les modèles Django sur les types du frontend** (`frontend/src/types.ts`), qui est la référence métier la plus complète.
