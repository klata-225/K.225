# KLATA — Ce qui a changé

Les décisions et changements importants, du plus récent au plus ancien. À lire après un `git pull`.
Le détail ligne à ligne reste dans l'historique git.

---

## 10 décembre 2026

**Après le pull :** `pip install -r requirements.txt` (gunicorn et psycopg ajoutés) puis `python manage.py migrate`
(migrations `document 0015`, `0016`, `commissariat 0011` et `0012`).

### Rien n'est versé sans restitution
- **Avant :** une pièce jamais retirée partait « à l'administration » au bout de 180 jours, et la récompense était
  versée à l'inventeur. Le propriétaire perdait son argent sans récupérer sa pièce.
- **Maintenant :** la pièce reste au poste et l'argent reste bloqué tant que le propriétaire ne vient pas.
  Rappel au propriétaire au 7ᵉ jour ; l'équipe suit ces pièces dans la supervision.
- La variable `DEPOT_DUREE_MAX_JOURS` est supprimée.

### Pièce non conforme au guichet
- Nouveau lien pour l'agent : **« La pièce ne correspond pas au dossier »**, avant d'afficher le QR de décharge.
- Effet : **tout est annulé**. Dossier « remboursé », pièce gardée au poste (dépôt « en litige »), perte du
  propriétaire remise en recherche, rien pour l'inventeur. L'acte est inscrit au journal du guichet.
- API : `POST /api/v1/commissariat/reclamations/{id}/non-conforme/` (`remarque` facultative).
- Le **remboursement réel** de l'argent est confié à **Axell** (voir PRODUCTION.md, A.4).

### Conservation des données (loi n° 2013-450)
- **Un an après la clôture d'un dossier**, tout ce qui identifie la personne est effacé : nom, téléphone, numéro,
  naissance, description, photos. Avant, le nom et le téléphone restaient. Même effacement à la suppression d'un compte.
- **Perte sans suite pendant un an** : le déclarant est prévenu 15 jours avant, puis la déclaration est close et
  effacée. Nouvelles variables `PERTE_DUREE_MAX_JOURS=365` et `PERTE_AVERTISSEMENT_JOURS=15`.
- La politique de confidentialité donne enfin ces durées (+ 10 ans pour les traces de paiement, OHADA).

### Textes alignés sur ce que fait vraiment l'application
- **Photo avant paiement** : c'est un **aperçu flouté** et la fin du numéro, plus « la photo ».
- **Retrait au commissariat** : plus de « 48 h pour vous y rendre » ; la pièce attend son propriétaire.
- **Argent de l'inventeur** : crédité sur le **solde KLATA**, puis retiré vers Mobile Money ; il arrive quand le
  propriétaire **récupère** sa pièce (pas au dépôt).
- **Pack** : plus de « pourboire » annoncé (le serveur le refuse dans un pack).
- **Pièces expirées** : acceptées (la FAQ disait le contraire).
- **Moyens de paiement** : Wave, Orange Money, MTN MoMo, Moov Money, Djamo — pas de carte bancaire.
- **CGU** : délai de dépôt en heures **ouvrées**, code de dépôt reçu **par SMS**, étapes réelles de la restitution,
  plus de gendarmerie ni de diplômes.

### Horaires des commissariats
- Les postes sont ouverts 24h/24 (urgences : **100**), mais les démarches suivent les horaires de bureau.
- Tous les postes : dépôts et retraits **08h00 – 17h00 en semaine** (valeur par défaut des nouveaux postes).
- **Week-end fermé par défaut**, à ouvrir poste par poste là où un agent formé est présent
  (migration `commissariat 0012`).
- Attention : les 44 postes acceptent encore tous les dépôts. Décocher les postes non partenaires (PRODUCTION.md, A.6).

### Photos avant paiement
- Le **texte** est masqué (quelques lettres du nom, le numéro) ; la **photo** reste floutée en entier.
- Le masquage ciblé de la photo par OCR attend les photos d'exemple des pièces (PRODUCTION.md, C).

### Production et tests
- **gunicorn 27.0.1** et **psycopg 3.3.6** ajoutés à `requirements.txt`.
- DEPLOIEMENT.md : nouvelle section **Première installation** (commandes, service systemd, postes à décocher).
- Tests e2e alignés sur la règle des packs et l'interface actuelle ; trois textes trop pâles rendus lisibles
  (barre d'onglets, montants reçus, texte sous « Retirer mon argent »).

### Réparations
- **Deux migrations `document 0014`** créées en parallèle (Vincent et Axell) : réunies par `0015_merge`.
  *Leçon :* faire un `git pull` avant de créer une migration, et se prévenir.
- **Conflits Git commités** dans 6 fichiers de tests (commit `9e7dd84`, après un `git stash pop`) : résolus.
  *Leçon :* vérifier `git diff` avant de commiter ; un stash en conflit ne bloque pas le commit.

---

## 3 décembre 2026 (Axell)

- **Alertes de correspondance plus fiables** : SMS au numéro de contact pour une perte déclarée sans compte ;
  nouvelle comparaison quand une pièce ou une perte redevient disponible ; la **date de naissance** inscrite sur la
  pièce trouvée écarte les homonymes (ou valide un nom proche, avec une alerte « à vérifier »).
- **« J'ai trouvé »** : numéro et date de naissance exigés à la déclaration (CNI, passeport, permis).
- **« C'est ma pièce »** : refusé si la déclaration de perte ne correspond pas à la pièce.
- **Relance unique** de l'inventeur qui n'a pas payé ses 100 F d'annonce, après 24 h (`RELANCE_FRAIS_HEURES`).
- Tests de bout en bout au prix de 3 000 F.

---

## 2 décembre 2026

### Nouveaux prix
- **CNI et attestation d'identité : 3 000 F** (2 500 inventeur, 300 police, 200 KLATA), au lieu de 5 000 F.
  *Pourquoi :* tout le monde peut perdre sa pièce ; 5 000 F aurait fait polémique.
- Inchangés : permis et carte grise 7 000 F (5 500 / 800 / 700), passeport et carte bancaire 10 000 F
  (8 000 / 1 000 / 1 000).

### Nouvelle règle des packs
- **Avant :** 15 000 F fixes, dès 3 pièces.
- **Maintenant :** pièces d'un même propriétaire trouvées par **la même personne**, **dès 2 pièces** (deux cartes
  bancaires ou deux permis comptent). Prix = somme des **prix en pack** (CNI et attestation 2 500, permis et carte
  grise 5 500, passeport et carte bancaire 8 000), **jamais plus de 15 000 F**. Répartition **80 % inventeur,
  10 % police, 10 % KLATA**. Le pack n'est proposé que s'il coûte moins cher qu'à l'unité.
- Prix en pack réglable par type dans le back-office (champ `prix_pack`).
- Variables : `PACK_MIN_DOCUMENTS`, `PACK_PLAFOND`, `PACK_TAUX_POLICE`, `PACK_TAUX_KLATA`. Les anciennes
  (`PACK_PRIX`, `PACK_PART_POLICE`, `PACK_COMMISSION_KLATA`) empêchent le démarrage.

### Pourcentages sur l'accueil
- L'accueil, la FAQ, la page À propos et les CGU montrent la répartition **en pourcentages** (CNI : 83 % inventeur,
  10 % police, 7 % KLATA), calculés depuis la grille du serveur.

---

## 17 au 19 novembre 2026

- **Refonte du frontend** (accueil, espace personnel) et tests e2e alignés.
- **Design du back-office** (thème Unfold, dossier `backend/templates/`) et de l'espace compte.

---

## Décisions produit en vigueur

1. **Un seul compte par personne**, identifié par son numéro vérifié par SMS. Le rôle (perdant ou inventeur)
   appartient au dossier, pas au compte.
2. **Déclarer une perte est gratuit et sans compte** ; le numéro est la clé de rattachement.
3. **C'est la personne qui détient la pièce qui accorde l'accès**, après comparaison des informations.
4. **Avant paiement**, aperçu flouté et informations partiellement masquées ; tout se dévoile après.
5. **Le paiement vient en dernier**, puis dépôt au commissariat et retrait par le propriétaire avec son code.
6. **Rien n'est versé sans restitution.** Pièce non conforme : tout est annulé.
7. **Remboursement réel** : Axell.
8. **Le commissariat est ouvert 24h/24, KLATA suit l'agent formé** : 08h00 – 17h00 en semaine, week-end seulement
   là où un agent formé est présent.
