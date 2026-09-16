# Audit des incohérences du backend KLATA

> Document de référence pour te retrouver dans le code. Chaque app est analysée avec ses incohérences, classées par gravité.

---

## Sommaire

1. [Incohérences transversales (toutes apps)](#incohérences-transversales)
2. [App `compte`](#app-compte)
3. [App `document`](#app-document)
4. [App `transaction`](#app-transaction)
5. [App `notification`](#app-notification)
6. [App `base`](#app-base)
7. [App `api`](#app-api)
8. [Récapitulatif des imports](#récapitulatif-des-imports)

---

## Incohérences transversales

### 1. Imports incohérents : `document.` vs `backend.document.`

C'est **la** incohérence majeure du projet. Deux styles d'imports coexistent :

| Style | Fichiers concernés |
|-------|-------------------|
| `from document.models...` (relatif, **sans** `backend.`) | `document/models/*.py`, `document/serializers/*.py`, `document/viewsets/*.py`, `document/urls.py`, `document/admin/admin.py`, `document/viewsets/__init__.py` |
| `from backend.document...` (avec `backend.`) | `transaction/*`, `notification/*`, `compte/*` |

**Conséquence** : selon le répertoire depuis lequel Django est lancé, l'un des deux styles échoue. Si tu lances `manage.py` depuis `backend/`, les imports `document.` fonctionnent mais les imports `backend.` échouent (et inversement). **Il faut uniformiser** — le plus sûr est `backend.` partout.

### 2. Emojis dans les messages backend

Contrairement à la règle (pas d'emojis), on trouve des emojis dans :
- `transaction/migrations/0003_...py` : `'En séquestre 🔒'`, `"Libéré à l'inventeur ✅"`, `'Échoué ❌'`
- `transaction/viewsets/transaction_viewsets.py` : `'Séquestre libéré à l'inventeur ✅'`
- `notification/viewsets/notification_viewets.py` : `'Notification marquée comme lue ✅'`, `'Toutes les notifications marquées comme lues ✅'`

**Note** : les migrations `0003` contiennent des emojis alors que les modèles actuels (`transaction.py`) n'en ont plus — les migrations et les modèles sont **désynchronisés**.

### 3. `SECRET_KEY` et `DEBUG`

- `SECRET_KEY = os.environ.get('SECRET_KEY')` → **peut être `None`** si `.env` absent. Django plantera au démarrage.
- `DEBUG = True` → à passer à `False` en production.
- `ALLOWED_HOSTS = ['localhost', '127.0.0.1']` → à compléter pour le déploiement.

### 4. `AUTH_USER_MODEL = 'compte.Compte'`

Le modèle utilisateur est bien défini, mais **la migration initiale `0001` de `compte` doit exister avant toute autre migration** qui référence `settings.AUTH_USER_MODEL`. Vérifie l'ordre des migrations.

---

## App `compte`

### 🔴 Critique : méthode `envoyer` définie **deux fois** dans `otp_viewset.py`

```python
@action(detail=False, methods=['post'])
def envoyer(self, request):
    ...          # ← 1ère définition VIDE (juste des points de suspension)

@action(detail=False, methods=['post'])
def envoyer(self, request):
    """Reçoit telephone + type_compte ..."""
    serializer = EnvoiOTPSerializer(data=request.data)
    ...
```

La **première** définition écrase la seconde (Python garde la dernière). Résultat : l'endpoint `envoyer` ne fait **rien** (il retourne `None`). **Supprime la première définition vide.**

### 🟠 Incohérence : `VerificationOTPSerializer` vs `verifier`

- Le serializer `VerificationOTPSerializer` déclare `type_compte` et `ville` comme champs **requis/optionnels**.
- Mais la vue `verifier` ne lit **que** `telephone` et `otp_code` — `type_compte` et `ville` sont ignorés.
- **Incohérence** : le serializer exige `type_compte` (obligatoire) alors que la vue ne l'utilise pas. Le frontend devra l'envoyer inutilement.

### 🟠 `get_or_create` avec `username=telephone`

Dans `envoyer` :
```python
compte, created = Compte.objects.get_or_create(
    telephone=telephone,
    defaults={'username': telephone, 'type_compte': type_compte}
)
```
- Si le compte existe déjà avec un **autre** `type_compte`, le `type_compte` n'est **pas mis à jour** (le `defaults` ne s'applique qu'à la création).
- `username` = numéro de téléphone → contient `+225` → **invalide** car `username` ne peut pas contenir `+` selon le validateur Django (`UnicodeUsernameValidator`). **Risque d'erreur à la création.**

### 🟠 OTP retourné en clair

```python
return Response({
    'message': f'Code OTP envoyé au {telephone}',
    'otp': otp  # ← à supprimer en production !
})
```
Le code OTP est renvoyé dans la réponse (utile en dev, **dangereux en prod**). Le commentaire le reconnaît mais rien ne le conditionne à `DEBUG`.

### 🟡 `CompteViewSet` : pas de `perform_create` / `perform_update`

Le viewset `profil` est un `ModelViewSet` avec `permission_classes = [IsAuthenticated]` et `get_queryset` filtré sur `self.request.user.id`. Mais :
- Pas de `perform_create` → un utilisateur peut créer un compte via `POST /api/compte/profil/` (mais le serializer rend `telephone` en read_only, donc incohérent avec la création).
- Le `CompteSerializer` a `telephone` en `read_only` mais le viewset est un `ModelViewSet` (permet la création) → **contradiction**.

### 🟡 `type_compte` non requis dans le modèle mais requis dans le serializer

- Modèle : `type_compte` a `blank=True` (optionnel).
- `EnvoiOTPSerializer` : `type_compte` est un `ChoiceField` **obligatoire**.
- Incohérence entre modèle et serializer.

### 🟡 Migrations `compte`

- `0001_initial.py` : `telephone` est `unique=True` **sans** `null=True`.
- `0002_alter_compte_telephone.py` : ajoute `blank=True, null=True`.
- Le modèle actuel a `blank=True, null=True` → cohérent avec `0002`, mais vérifie que `0003` (type_compte) est bien appliqué.

---

## App `document`

### 🔴 Imports relatifs `document.` (voir transversale)

Tous les fichiers de `document` utilisent `from document.models...` / `from document.serializers...` / `from document.viewsets...` **sans** `backend.`. C'est incohérent avec `transaction`, `notification`, `compte` qui utilisent `backend.`.

### 🟠 `perdu_viewset.py` : `get_queryset` casse la recherche publique

```python
def get_queryset(self):
    return DeclarationPerte.objects.filter(perdant=self.request.user, active=True)
```
- L'action `rechercher` est publique (`AllowAny`), mais elle n'utilise **pas** `get_queryset` (elle filtre directement sur `DeclarationDecouverte`), donc OK.
- **Mais** : pour un utilisateur **non connecté**, `self.request.user` est `AnonymousUser` → `filter(perdant=AnonymousUser)` peut lever une erreur ou retourner vide selon le contexte. Les autres viewsets (`transaction`, `notification`) gèrent ce cas avec `if self.request.user.is_anonymous: return ...none()`. **`document` ne le gère pas.**

### 🟠 `perdu_viewset.py` : `rechercher` ne filtre pas sur le nom

```python
correspondances = DeclarationDecouverte.objects.filter(
    type_document=type_document,
    statut='en_attente',
    active=True
)
```
Le paramètre `nom_proprietaire` est récupéré mais **jamais utilisé** dans le filtre. La recherche ignore donc le nom → retourne des correspondances fausses.

### 🟠 `perdu_viewset.py` : `rechercher` ne vérifie pas `type_document`

Si `type_document` est absent de `request.data`, le filtre `type_document=None` retourne vide sans message d'erreur clair. Pas de validation.

### 🟡 `trouver_viewset.py` : pas de gestion `is_anonymous`

Même problème que `perdu` : `get_queryset` filtre sur `inventeur=self.request.user` sans vérifier `is_anonymous`. Avec `IsAuthenticated` en permission, c'est moins grave, mais le pattern est incohérent avec les autres apps.

### 🟡 `type_document_viewset.py` : indentation bizarre

```python
class TypeDocumentViewSet(viewsets.ReadOnlyModelViewSet):
        # Quelles données montrer ?
    queryset = TypeDocument.objects.filter(active=True)
        # Comment les convertir en JSON ?
    serializer_class = TypeDocumentSerializer
        # Qui peut accéder  ?
    permission_classes = [permissions.AllowAny]
```
Les commentaires sont **mal indentés** (8 espaces au lieu de 4). Fonctionnel mais illisible.

### 🟡 Nom de fichier `type_document_sz_.py`

Le serializer s'appelle `type_document_sz_.py` (avec `sz_` bizarre) alors que les autres sont `perdu_serializer.py`, `trouver_serializer.py`. **Nom incohérent** → renommer en `type_document_serializer.py`.

### 🟡 `DeclarationPerteSerializer.validate` : logique discutable

```python
if not data.get('numero_document') and not data.get('nom_proprietaire'):
    raise serializers.ValidationError(...)
```
`nom_proprietaire` est **obligatoire** dans le modèle (`blank=False`), donc cette validation est **redondante** — le champ ne peut pas être vide de toute façon.

---

## App `transaction`

### 🟠 `transaction_serializer.py` : `commission_klata` et `montant_inventeur` en read_only mais jamais remplis

Le serializer met `commission_klata` et `montant_inventeur` en `read_only_fields`, mais **aucune logique** ne les calcule à la création. Le modèle les a en `default=0` (via migration `0003`). Résultat : une transaction créée aura `commission_klata=0` et `montant_inventeur=0` **sauf si** le code les remplit ailleurs (ce qui n'est pas le cas). **Incohérence fonctionnelle** : les montants ne sont jamais dérivés de `TypeDocument`.

### 🟠 `transaction_viewsets.py` : `initier_sequestre` ne vérifie pas que l'utilisateur est le `perdant`

```python
transaction = self.get_object()
if transaction.statut != 'en_attente':
    ...
```
`get_object()` utilise `get_queryset()` qui filtre sur `perdant=self.request.user` **OU** `inventeur=self.request.user`. Donc un **inventeur** peut appeler `initier_sequestre` sur une transaction où il est inventeur → il peut initier le paiement à la place du perdant. **Il faut vérifier `transaction.perdant == request.user`.**

### 🟠 `transaction_viewsets.py` : `liberer` retourne un emoji

`'Séquestre libéré à l'inventeur ✅'` → à retirer (règle pas d'emojis).

### 🟡 `paiement_declaration_viewsets.py` : double gestion des déclarations

- `perform_create` fait `paiement.declarations.set(declarations)`.
- Le serializer `PaiementDeclarationSerializer.create` fait **aussi** `paiement.declarations.set(declarations)`.
- **Double traitement** → risque de doublon ou de comportement inattendu. Un seul endroit suffit.

### 🟡 `webhook_viewsets.py` : `WebhookSerializer` exige `montant` et `telephone` mais la vue ne les utilise pas

Le serializer `WebhookSerializer` a `montant` et `telephone` **obligatoires**, mais la vue `genius_pay` ne lit que `reference` et `statut`. Le webhook échouera si Genius Pay n'envoie pas `montant`/`telephone`. **Champs inutilement requis.**

### 🟡 `webhook_viewsets.py` : pas de vérification de signature

Un webhook public (`AllowAny`) qui met à jour des paiements **sans vérifier l'authenticité** de la requête (signature HMAC, secret partagé). **Risque de sécurité** : n'importe qui peut marquer un paiement comme `paye`.

### 🟡 Migrations `transaction` désynchronisées avec le modèle

- `0003` : statuts avec emojis (`'En séquestre 🔒'`, `'Libéré à l'inventeur ✅'`, `'Échoué ❌'`).
- Modèle `transaction.py` : statuts **sans** emojis (`'En séquestre '`, `"Libéré à l'inventeur "`, `'Échoué '`).
- **Les migrations et le modèle ne correspondent pas** → si tu refais `migrate` depuis zéro, les valeurs de statut diffèrent.

---

## App `notification`

### 🟠 Nom de fichier `notification_viewets.py` (faute de frappe)

Le fichier s'appelle `notification_viewets.py` (au lieu de `notification_viewsets.py`). **Faute de frappe** dans le nom → renommer pour cohérence.

### 🟡 Emojis dans les messages

`'Notification marquée comme lue ✅'` et `'Toutes les notifications marquées comme lue ✅'` → à retirer.

### 🟡 `NotificationSerializer` : `destinataire` en read_only mais pas de `perform_create`

Le serializer met `destinataire` en `read_only`, mais le viewset `NotificationViewSet` est un `ModelViewSet` **sans `perform_create`**. Donc :
- `POST /api/notification/` échouera car `destinataire` est requis par le modèle mais read_only dans le serializer.
- **Il manque un `perform_create`** qui assigne `destinataire=self.request.user`.

### 🟡 `marquer_lu` : pas de vérification que la notification appartient à l'utilisateur

`get_object()` utilise `get_queryset()` filtré sur `destinataire=self.request.user`, donc c'est OK. Mais `tout_marquer_lu` utilise `self.get_queryset().update(...)` → OK aussi. Pas de bug ici, mais à noter que `marquer_lu` ne vérifie pas explicitement.

---

## App `base`

### 🟠 `StandardModel` : `ordering` dans une classe abstraite

```python
class StandardModel(models.Model):
    class Meta:
        abstract = True
        ordering = ['-created_at']
```
- `ordering = ['-created_at']` est défini dans la classe abstraite → **hérité par tous les modèles** qui en héritent.
- `Notification` redéfinit `ordering = ['-created_at']` (redondant mais OK).
- `TypeDocument` redéfinit `ordering = ['nom']` (OK, écrase).
- **Attention** : `DeclarationPerte` et `DeclarationDecouverte` héritent de `ordering = ['-created_at']` sans le savoir. Ce n'est pas un bug, mais c'est implicite.

### 🟡 `base/models/__init__.py` est vide

Le fichier `__init__.py` de `base/models/` est **vide**. Les modèles sont importés via `from backend.base.models.utils.standard_model import StandardModel`. C'est fonctionnel mais le `__init__.py` vide est incohérent avec les autres apps qui exportent leurs modèles.

### 🟡 App `base` sans `urls.py`, `views.py`, `admin.py`

L'app `base` ne contient que `apps.py`, `migrations/`, `models/`. Pas de `urls.py`, `views.py`, `admin.py`. C'est **normal** pour une app utilitaire (modèle abstrait), mais à documenter pour éviter la confusion.

---

## App `api`

### 🟠 Indentation dans `api/urls.py`

```python
urlpatterns = [
    path('document/', include('document.urls')),
    path('compte/', include('compte.urls')),
    path('transaction/', include('transaction.urls')),  # ← ajoute
        path('notification/', include('notification.urls')),  # ← ajoute
]
```
La ligne `path('notification/', ...)` est **mal indentée** (8 espaces au lieu de 4). Fonctionnel mais incohérent.

### 🟡 `api/views.py` et `api/models.py` vides

`api/views.py` ne contient que `from django.shortcuts import render` et `api/models.py` est vide. L'app `api` sert juste de **routeur central** (elle inclut les URLs des autres apps). C'est OK mais les fichiers vides sont trompeurs.

### 🟡 `api/admin.py` vide

`api/admin.py` est vide alors que les autres apps ont un admin. Pas grave (l'app n'a pas de modèle), mais incohérent.

---

## Récapitulatif des imports

| App | Style d'import | Fichiers |
|-----|----------------|----------|
| `compte` | `backend.compte...` | ✅ cohérent |
| `document` | `document...` (sans `backend.`) | ❌ incohérent |
| `transaction` | `backend.transaction...` | ✅ cohérent |
| `notification` | `backend.notification...` | ✅ cohérent |
| `base` | `backend.base...` | ✅ cohérent |

**Action recommandée** : convertir tous les imports de `document` en `backend.document...` pour uniformiser.

---

## Priorités de correction

### 🔴 Critique (bloquant)
1. **`compte/viewsets/otp_viewset.py`** : supprimer la 1ère définition vide de `envoyer`.
2. **Imports `document.`** → `backend.document.` partout (sinon le projet ne démarre pas selon le cwd).

### 🟠 Important
3. `username=telephone` avec `+225` → invalide (validateur Django).
4. `initier_sequestre` : vérifier que l'utilisateur est bien le `perdant`.
5. `rechercher` (perdu) : utiliser `nom_proprietaire` dans le filtre.
6. `transaction_serializer` : calculer `commission_klata`/`montant_inventeur` depuis `TypeDocument`.
7. Webhook : vérifier la signature Genius Pay.
8. `NotificationViewSet` : ajouter `perform_create` pour `destinataire`.

### 🟡 Cosmétique
9. Retirer les emojis des messages et migrations.
10. Renommer `type_document_sz_.py` → `type_document_serializer.py`.
11. Renommer `notification_viewets.py` → `notification_viewsets.py`.
12. Corriger l'indentation dans `api/urls.py` et `type_document_viewset.py`.
13. Harmoniser les migrations avec les modèles (emojis dans `0003`).