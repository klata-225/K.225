# KLATA — Plateforme de récupération de documents perdus

> **Analyse du backend** — état des lieux, ce qui est bien fait, ce qui est incomplet ou cassé, et les prochaines étapes.

---

## 1. Vue d'ensemble du projet

| Élément | Technologie |
|---|---|
| Backend | Django 6.0.7 + Django REST Framework 3.17.1 |
| Auth | JWT (SimpleJWT) + OTP par SMS (Africa's Talking, non branché) |
| Paiement | Genius Pay (simulé, non branché) |
| Base de données | SQLite (dev) |
| Frontend | Vite + React (dossier `frontend/`) |

**Concept métier** : un *inventeur* trouve un document perdu et le déclare. Un *perdant* déclare sa perte. Le système fait correspondre les deux (matching), le perdant paie une récompense en séquestre, et l'inventeur reçoit sa part après finalisation.

---

## 2. Ce qui est BIEN FAIT ✅

### Architecture & organisation
- **Séparation claire en apps Django** : `compte`, `document`, `transaction`, `notification`, `base`, `api`. Chaque domaine a son propre modèle, serializer, viewset, admin et migrations.
- **Modèle de base abstrait `StandardModel`** (`base/models/utils/standard_model.py`) : fournit `created_at`, `updated_at`, `active` et un tri par défaut. Bonne pratique de DRY.
- **Modèle utilisateur personnalisé** `Compte(AbstractUser)` avec `USERNAME_FIELD = 'telephone'` et `AUTH_USER_MODEL` correctement configuré dans `settings.py`.
- **Structure de tests pensée** (`tests/unit`, `feature`, `smoke`, `browser`, `support`) avec une `BaseTestCase` et un `bootstrap.py`. Le README des tests documente l'intention.

### Sécurité & bonnes pratiques
- **JWT avec expiration courte** : access 15 min, refresh 7 jours.
- **Rate limiting** (`DEFAULT_THROTTLE_RATES`) : anon 10/min, user 100/min, et un scope dédié `otp_burst` (5/min) sur l'envoi d'OTP — bonne protection anti-spam SMS.
- **Permissions par action** : la recherche publique de correspondance est `AllowAny`, le reste est `IsAuthenticated`. Les viewsets filtrent les querysets par utilisateur connecté (chaque utilisateur ne voit que ses propres données).
- **OTP** : génération à 6 chiffres, expiration 5 min, effacé après usage, `is_verified` mis à jour. Le code n'est renvoyé qu'en `DEBUG` ou via `EXPOSE_OTP` (bonne pratique).
- **Webhook Genius Pay** : vérification d'un jeton de sécurité (`X-Genius-Webhook-Token`) si configuré.
- **Machine à états sur `Transaction`** : validation des transitions de statut (ex. `en_attente → en_sequestre → libere`) et immuabilité des montants une fois le paiement initié. C'est une vraie bonne pratique métier.

### Logique métier
- **Moteur de matching automatique** (`document/signals.py`) : déclenché en `post_save` sur perte et découverte, exécuté en thread asynchrone (`transaction.on_commit` + `threading.Thread`), avec normalisation du texte (accents, casse) pour comparer numéro et nom. Il crée la `Transaction` de séquestre et notifie les deux parties.
- **Grille tarifaire sur `TypeDocument`** : `montant_recompense`, `commission_klata` et propriété calculée `montant_inventeur`.
- **Paiement de déclaration** : 100 FCFA forfaitaires par l'inventeur, couvrant plusieurs déclarations (ManyToMany).

### API
- **Routers DRF** propres par app, montés sous `/api/`.
- **Swagger** : `drf-yasg` est installé (bien que non branché dans les URLs — voir plus bas).
- **CORS** configuré pour le frontend local (localhost:3000).

---

## 3. Ce qui est INCOMPLET ou CASSÉ ❌

### 🔴 Bloquant — le projet ne démarre pas
1. **Incohérence des imports `backend.`** : les apps sont déclarées dans `INSTALLED_APPS` sans préfixe (`'document.apps.DocumentConfig'`, `name = 'document'`), mais **tous** les imports internes utilisent `backend.document...`, `backend.compte...`, etc. Résultat : `RuntimeError: Model class backend.document.models.type_document.TypeDocument doesn't declare an explicit app_label`. Le projet **ne peut pas être lancé** (`manage.py check` échoue).
   - **Correctif** : soit ajouter `backend.` partout (apps, urls, settings, migrations), soit retirer `backend.` de tous les imports. Il faut choisir **une** convention et l'appliquer partout.
2. **`backend/` n'est pas un package** : pas de `__init__.py` à la racine de `backend/`. Le projet ne fonctionne que si `c:\Users\Andre\K.225` est dans le `PYTHONPATH` (namespace package). Fragile et non reproductible.

### 🔴 Incohérences modèle ↔ migrations ↔ serializer
3. **`Compte`** : le modèle actuel a `adresse`, `piece_identite_recto`, `piece_identite_verso`, mais **pas** `photo_profil`. Or :
   - le serializer `CompteSerializer` référence `photo_profil` (champ inexistant → erreur),
   - l'admin `CompteAdmin` référence `photo_profil` (erreur),
   - la migration `0001_initial` a `photo_profil` mais pas `adresse`/`piece_identite_*`.
   → **Aucune migration ne correspond au modèle actuel.** Il manque une migration pour ajouter `adresse` et `piece_identite_*` et supprimer `photo_profil`.
4. **`DeclarationDecouverte`** : le modèle actuel a `description_perte` et `piece_identite_recto/verso`, mais **pas** `numero_document`, `nom_sur_document`, `photo_document`. Or :
   - le serializer `DeclarationDecouverteSerializer` référence `numero_document`, `nom_sur_document`, `photo_document` (inexistants),
   - le viewset `perdu_viewset.py` (action `rechercher`) filtre sur `nom_sur_document` (inexistant),
   - `signals.py` lit `decouverte.numero_document` et `decouverte.nom_sur_document` (inexistants),
   - l'admin `DeclarationDecouverteAdmin` cherche sur `nom_sur_document`,
   - le test `test_document.py` crée des découvertes avec `numero_document` et `nom_sur_document`.
   → **Le modèle et tout le code qui l'utilise sont désynchronisés.** Il faut soit restaurer ces champs dans le modèle, soit corriger tout le code.
5. **`DeclarationPerte`** : le modèle actuel a `categorie_permis`, `type_declaration`, `piece_identite_*`, mais **pas** `date_naissance`, `lieu_naissance`, `taille_approx`. Or le serializer `DeclarationPerteSerializer` référence `date_naissance`, `lieu_naissance`, `taille_approx` (inexistants), et le test les utilise aussi.

### 🟠 Bugs de code
6. **`compte/models/compte.py`** : utilise `forms.CharField` pour `telephone` sans importer `forms` (et c'est un champ de modèle, pas un champ de formulaire — devrait être `models.CharField`). Erreur `NameError` au chargement.
7. **`document/signals.py`** : import `from transaction.models.transaction import Transaction` sans préfixe `backend.` — incohérent avec le reste et cassé selon la convention choisie.
8. **`transaction/viewsets/transaction_viewsets.py`** : message de réponse avec emoji `✅` (à retirer selon les préférences du projet) et `liberer` est réservé à `IsAdminUser` mais sans vérification que l'utilisateur est bien admin du séquestre.
9. **`compte/urls.py`** : le router enregistre `profil` pour `CompteViewSet` (ModelViewSet complet) — expose des actions `create/update/delete` sur le profil qui ne devraient pas exister (le profil ne devrait être que lecture/mise à jour partielle).

### 🟠 Fonctionnalités non branchées (TODO)
10. **Envoi SMS OTP** : commenté (`# TODO: Envoyer le SMS via Africa's Talking`). En dev le code est renvoyé, mais en prod rien n'est envoyé.
11. **Paiement Genius Pay** : entièrement simulé (`lien_paiement = f"https://geniuspay.ci/..."`). Aucun appel API réel, ni dans `initier_sequestre`, ni dans `initier_paiement`.
12. **Swagger** : `drf-yasg` est dans `requirements.txt` mais **aucune URL Swagger** n'est déclarée dans `klata/urls.py`.
13. **Notifications** : le modèle et l'API existent, mais **aucun canal réel** (SMS/Push Firebase) n'est implémenté — seules les notifications `MATCH` sont créées par le signal.

### 🟠 Tests
14. **Couverture très faible** : seul `tests/unit/test_document.py` contient de vrais tests (matching). `compte/tests/tests.py` et `notification/tests/tests.py` sont vides. `feature/`, `smoke/`, `browser/`, `support/` sont vides.
15. **Le test existant est fragile** : il utilise `time.sleep(0.5)` pour attendre le thread de matching — non déterministe. Il référence aussi des champs inexistants (`numero_document`, `nom_sur_document` sur découverte), donc il ne passe pas en l'état.

### 🟠 Divers
16. **`DEBUG = True`** en dur dans `settings.py` — à passer en variable d'environnement.
17. **`SECRET_KEY`** lu depuis `.env` mais **aucun `.env` n'est fourni** ni documenté (le projet ne démarre pas sans lui).
18. **`requirements.txt`** est encodé en UTF-16 (inhabituel) et épinglé à des versions très récentes (Django 6.0.7, Python 3.14). À vérifier la compatibilité réelle.
19. **`ALLOWED_HOSTS`** limité à localhost — normal en dev, mais à paramétrer pour la prod.
20. **`api/`** est une app quasi vide (juste des URLs de montage) — le nom est trompeur, le routage réel est dans chaque app.

---

## 4. Prochaines étapes recommandées (par priorité)

### Étape 1 — Rendre le projet lançable (bloquant)
- [ ] Choisir **une** convention d'import (`backend.` partout **ou** sans préfixe partout) et l'appliquer à : `INSTALLED_APPS`, `apps.py`, `urls.py`, tous les imports de modèles/serializers/viewsets/signals, et les migrations.
- [ ] Ajouter `__init__.py` à `backend/` (ou déplacer `manage.py`/`klata` à la racine) pour un lancement reproductible.
- [ ] Fournir un `.env.example` documentant `SECRET_KEY`, `EXPOSE_OTP`, `GENIUS_PAY_WEBHOOK_TOKEN`, etc.
- [ ] Corriger `compte/models/compte.py` : `forms.CharField` → `models.CharField`.

### Étape 2 — Réconcilier modèles ↔ migrations ↔ code
- [ ] Générer les migrations manquantes pour `Compte` (`adresse`, `piece_identite_*`, retirer `photo_profil`).
- [ ] Décider du schéma de `DeclarationDecouverte` : soit restaurer `numero_document`/`nom_sur_document`/`photo_document`, soit corriger serializer, viewset, signals, admin et tests.
- [ ] Décider du schéma de `DeclarationPerte` : soit restaurer `date_naissance`/`lieu_naissance`/`taille_approx`, soit corriger serializer et tests.
- [ ] Corriger `document/signals.py` (import `Transaction` + champs lus).

### Étape 3 — Sécuriser et fiabiliser
- [ ] Passer `DEBUG` en variable d'environnement.
- [ ] Restreindre `CompteViewSet` (profil) à lecture/mise à jour, pas de create/delete.
- [ ] Retirer les emojis des messages API.
- [ ] Rendre le test de matching déterministe (sans `time.sleep`).

### Étape 4 — Brancher les intégrations réelles
- [ ] Envoi SMS OTP via Africa's Talking (ou autre fournisseur).
- [ ] Intégration Genius Pay (initiation + confirmation webhook).
- [ ] Ajouter les URLs Swagger (`drf-yasg`).
- [ ] Implémenter les canaux de notification (SMS/Push Firebase).

### Étape 5 — Compléter les tests
- [ ] Tests unitaires : OTP, machine à états `Transaction`, calculs de montants.
- [ ] Tests d'API (feature) : flux complet inventeur → perdant → paiement → libération.
- [ ] Tests smoke : santé des endpoints.

---

## 7. Analyse du FRONTEND — champs requis par le backend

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
1. **`Compte`** : restaurer `photo_profil` (ou renommer `avatarUrl`), garder `adresse` + `piece_identite_*`, ajouter `first_name`/`last_name` (déjà dans AbstractUser).
2. **`DeclarationDecouverte`** : **restaurer** `numero_document`, `nom_sur_document`, `photo_document` (le frontend et les tests les utilisent).
3. **`DeclarationPerte`** : **restaurer** `date_naissance`, `lieu_naissance`, `taille_approx`.
4. **Créer `Demande`** (ou enrichir `Transaction`) avec tous les champs de la section 7.2.D.
5. **Créer les apps `commissariat`** (dépôt, réclamation, restitution, QR code, agent) et **`temoignage`**.
6. **Créer `AlerteUrgente`** pour le tableau de bord agent.
7. **Ajouter les champs de restitution** à `Transaction` : `restitution_code`, `is_confirmed_by_perdant`, `is_confirmed_by_inventeur`, `match_score`.
8. **Ajouter la tarification dégressive** (ou la calculer côté backend selon le nombre de documents).

> **Conclusion** : le backend actuel est une **ébauche** du flux de matching + séquestre. Le frontend, lui, couvre **tout le cycle de vie** (déclaration → matching → demande → paiement → dépôt commissariat → restitution → témoignage). Pour que les deux correspondent, il faut **aligner les modèles Django sur les types du frontend** (`frontend/src/types.ts`), qui est la référence métier la plus complète.
- [ ] Factories/fixtures dans `support/`.

---

## 5. Structure du backend

```
backend/
├── manage.py
├── requirements.txt
├── klata/            # Projet (settings, urls, wsgi, asgi)
├── api/              # Point de montage des URLs (/api/)
├── base/             # Modèle abstrait StandardModel
├── compte/           # Utilisateur, OTP, JWT, profil
├── document/         # Types de documents, pertes, découvertes, matching
├── transaction/      # Paiements 100 FCFA, séquestre, webhook Genius Pay
├── notification/     # Notifications (SMS/Push)
└── tests/            # unit / feature / smoke / browser / support
```

---

## 6. Commandes utiles

```bash
# Depuis backend/
python manage.py check          # Vérifie la config (échoue actuellement)
python manage.py makemigrations # À faire après correction des modèles
python manage.py migrate
python manage.py runserver
python manage.py test tests/    # Lance la suite de tests
```