# KLATA — Feuille de route vers la mise en service

Document de travail des fondateurs. Il liste, dans l'ordre, ce qui reste à faire pour que KLATA
soit utilisable par de vrais citoyens et de vrais commissariats.

Dernière mise à jour : 24 septembre 2026 (frontend aligné sur le compte unique).

---

## 1. Où nous en sommes

**Le frontend est avancé.** Le site public (accueil, recherche par nom, tarifs, à propos, pages
légales), la déclaration de perte, la déclaration de trouvaille, l'espace inventeur, l'espace
propriétaire et tout l'espace commissariat (dashboard, registre, enregistrement d'un dépôt par
code, remise d'une pièce avec vérification d'identité et QR de décharge) sont construits et
testés au navigateur.

**Le backend ne démarre pas.** Le modèle `Compte` déclare `telephone = forms.CharField(...)`,
un champ de formulaire là où Django attend un champ de modèle. Django lève
`TypeError: Field.__init__() got an unexpected keyword argument 'unique'` dès l'import. Rien ne
tourne tant que cette ligne n'est pas corrigée.

**Le frontend applique déjà le nouveau modèle.** Plus de type de compte, un seul espace, le
numéro de téléphone comme clé, la correspondance affichée à l'écran, l'accès accordé par
l'inventeur et l'affichage masqué avant paiement. Voir les chantiers 2 et 3, faits côté écran.

**Le backend, lui, ne reflète pas encore ces décisions.** Le compte porte toujours un
`type_compte` INVENTEUR / PERDANT, et le matching crée directement une transaction en demandant
le paiement — deux choses à supprimer.

---

## 2. Les décisions produit qui commandent le reste

Ces décisions sont prises. Tout le travail technique doit s'y conformer.

1. **Un seul compte par personne**, identifié par un numéro de téléphone vérifié par SMS. Les
   types de compte INVENTEUR / PERDANT disparaissent. Le rôle appartient au **dossier**, pas au
   compte : la même personne peut avoir une pièce perdue et une pièce trouvée en cours.
2. **Déclarer une perte ne demande aucune inscription.** Le numéro de téléphone est obligatoire
   dans le formulaire : c'est la clé de rattachement.
3. **La correspondance s'affiche à l'écran**, pendant la recherche par nom — pas par
   notification. « Deux personnes déclarent avoir trouvé une CNI et un permis à ce nom. » C'est
   là qu'on demande l'inscription pour récupérer.
4. **À l'inscription, la fusion se fait sur le numéro.** Les déclarations laissées sous ce
   numéro basculent dans le compte. Si le numéro a déjà un compte, la création est refusée :
   « ce numéro a déjà un compte, connectez-vous ».
5. **L'inventeur accorde l'accès.** Il compare les informations déclarées avec ce qui est écrit
   sur la pièce, puis ouvre l'accès — ou refuse, et le propriétaire reçoit un message de refus.
6. **Avant paiement, le propriétaire voit la photo et les informations partiellement masquées**
   (numéro de pièce caché ou flouté). Tout se dévoile après paiement.
7. **Le paiement vient en dernier**, après vérification visuelle. Puis rendez-vous de dépôt
   annoncé par l'inventeur, dépôt au commissariat, retrait par le propriétaire avec son code.
8. **Notifications par SMS et dans l'application.**
9. **Tarifs** : déclaration de perte gratuite, publication d'une trouvaille 100 FCFA, récompense
   5 000 (CNI) / 7 000 (permis) / 10 000 (passeport, carte bancaire), 90 % à l'inventeur, 10 %
   KLATA. Pack multi-documents 15 000 FCFA dès 3 pièces, 12 000 à l'inventeur (80 %).
   Quand plusieurs personnes ont trouvé chacune une pièce, chacune reçoit la récompense de la
   pièce qu'elle a rendue.

---

## 3. Le chemin, dans l'ordre

### Chantier 1 — Faire redémarrer le backend
*Sans ça, rien d'autre n'est vérifiable.*

- Corriger `telephone` en `models.CharField` dans `backend/compte/models/compte.py`.
- Lancer `python manage.py check` puis `migrate` et obtenir un serveur qui répond.
- Écrire un test minimal qui échoue si le serveur ne démarre plus.

### Chantier 2 — Le compte unique
*Frontend : fait. Backend : à faire.*

- Supprimer `type_compte` du modèle `Compte`, des sérialiseurs et de l'API OTP.
- `otp/envoyer` ne doit plus créer le compte au vol (`get_or_create`) : séparer clairement
  « connexion à un compte existant » et « création de compte », et refuser la création si le
  numéro existe déjà.
- ~~Côté frontend : fusionner les deux tableaux de bord en un seul espace, supprimer la
  redirection selon le rôle, garder les deux actions « J'ai perdu » et « J'ai trouvé »
  accessibles en permanence, et un portefeuille unique à deux sens.~~ **Fait.** Le rôle est
  désormais porté par le dossier (`src/lib/dossiers.ts`), l'espace unique est
  `src/components/space/MySpace.tsx`.

### Chantier 3 — Le parcours de perte tel que décidé
*Frontend : fait. Backend : à faire (persistance, SMS, contrôle réel des accès).*

- ~~Numéro de téléphone obligatoire dans la déclaration de perte, déclaration enregistrée sans
  compte, rattachée au numéro.~~ **Fait.**
- ~~Fusion des déclarations au numéro lors de la création du compte ou de la connexion.~~
  **Fait**, avec refus d'inscription si le numéro a déjà un compte.
- ~~Écran de résultats de recherche : afficher les correspondances et proposer l'inscription.~~
  **Fait.**
- ~~Étape « l'inventeur accorde l'accès », avec le refus notifié.~~ **Fait.**
- ~~Affichage masqué avant paiement, complet après paiement.~~ **Fait** (photo et numéro masqués).
- Reste au backend : l'accès doit être réellement contrôlé côté serveur, pas seulement à
  l'écran, et les notifications doivent partir par SMS.

### Chantier 4 — Le commissariat de bout en bout
Le frontend est prêt ; il attend ces routes :

- `GET /api/commissariat/dossiers/<code>/` — renvoie le dossier : pièce et numéro, identité et
  téléphone de celui qui dépose, identité du propriétaire (nom, prénoms, date et lieu de
  naissance), les deux récits (comment la pièce a été trouvée, comment elle a été perdue),
  le rendez-vous annoncé et le délai de dépôt.
- `POST /api/commissariat/depots/` — enregistre le dépôt (`code_dossier`, poste, état de la pièce).
- `POST /api/commissariat/reclamations/` puis `.../valider/` — ouvre la remise et génère le
  jeton signé par le citoyen en scannant le QR affiché par le poste.
- Registre des pièces : liste, recherche, détail, passage au statut « restituée ».

### Chantier 5 — Un matching qui tolère les fautes
- Remplacer la comparaison par sous-chaîne (qui produit des faux positifs : « KONAN » est
  contenu dans « KONAN KOUASSI ») par du **fuzzy matching** (`RapidFuzz`, puis `pg_trgm` avec
  index GIN côté base).
- Transformer le matching en **recherche à la demande** qui alimente l'écran de résultats, au
  lieu d'un signal `post_save` qui crée une transaction et réclame le paiement.

### Chantier 6 — La lecture automatique des pièces (OCR)
- OCR **auto-hébergé** (PaddleOCR ou Tesseract) ou sur l'appareil : envoyer des photos de CNI
  ivoiriennes à un service étranger poserait un problème au regard de la loi 2013-450.
- L'OCR **pré-remplit**, il ne décide jamais : champs modifiables, repli sur la saisie manuelle
  si la lecture échoue ou dépasse quelques secondes.
- Compression de la photo **sur le téléphone** avant l'envoi (forfait data limité).
- C'est ici que **Redis + Celery** deviennent justifiés : un OCR dans le processus Django
  bloquerait les ouvriers web. La file servira aussi aux SMS (avec reprise en cas d'échec), au
  floutage de la zone du numéro et à la purge des dossiers clôturés.

### Chantier 7 — Prêt pour la production
- **PostgreSQL** à la place de SQLite (SQLite plus les threads du matching provoque des
  `database is locked`).
- **Sécurité OTP** : compteur d'échecs par numéro et blocage temporaire. La limite actuelle
  (`otp_burst: 5/minute`) est par adresse IP, ce qui ne protège pas un numéro visé.
- **Photos privées** : stockage non public, accès par URL signée et de courte durée, journal des
  consultations, purge après la durée légale.
- Secrets hors du dépôt, `DEBUG=False`, HTTPS, sauvegardes de la base, journalisation et alertes.
- Passerelle SMS (Africa's Talking) et paiement Mobile Money réels : Wave, Orange Money, MTN.

---

## 4. Conformité et confiance

- Registre des traitements et mentions APDP-CI (loi 2013-450), conformes à ce que promet la page
  À propos : numéros jamais affichés publiquement, dossiers clôturés purgés.
- Convention écrite avec chaque commissariat partenaire : qui garde la pièce, qui la remet, sous
  quel registre.
- Conditions générales alignées sur le parcours réel (l'ordre paiement / dépôt doit être
  cohérent d'un bout à l'autre du texte).

---

## 5. Encore à trancher

- Le pack multi-documents à 15 000 FCFA s'applique-t-il seulement quand les pièces viennent
  d'un même inventeur ? (Notre hypothèse actuelle : oui.)
- Nombre de demandes d'accès simultanées autorisées sur une même pièce.
- Durée de validité d'un accès accordé.
- Que devient une pièce déposée au commissariat que personne ne vient récupérer.

---

## 6. Combien de temps

**Hypothèse de calcul :** nous sommes deux, à temps partiel — soirées et week-ends, environ
quinze heures par semaine chacun, soit **quatre jours-homme par semaine à deux**. Les durées
ci-dessous sont en jours-homme de travail effectif, hors attente extérieure.

| Chantier | Jours-homme | Remarque |
| --- | --- | --- |
| 1. Faire redémarrer le backend | 0,5 – 1 | Correction, migration, test de démarrage |
| 2. Le compte unique | 5 – 8 | 2–3 j backend, 3–5 j frontend |
| 3. Le parcours de perte | 5 – 8 | Le plus sensible : fusion par numéro, accès accordé, masquage |
| 4. Le commissariat de bout en bout | 4 – 6 | Le frontend est prêt, il manque les routes |
| 5. Matching tolérant aux fautes | 3 – 5 | RapidFuzz d'abord, `pg_trgm` ensuite |
| 6. Lecture automatique (OCR) + file | 8 – 12 | Le plus incertain : qualité de lecture sur pièces ivoiriennes |
| 7. Prêt pour la production | 6 – 10 | PostgreSQL, sécurité, stockage privé, SMS, Mobile Money |
| Conformité et documents | 2 – 4 | Notre part de travail, hors délais administratifs |
| Tests de bout en bout et pilote | 3 – 5 | Avec de vraies personnes, sur un vrai poste |
| **Total** | **37 – 59** | |

### Deux jalons, pas un seul

**Jalon A — pilote utilisable, sans OCR** (chantiers 1 à 5, la partie indispensable du 7, les
tests) : **25 – 38 jours-homme**, soit **6 à 10 semaines** à notre rythme actuel, ou **3 à
4 semaines** si l'un de nous s'y met à plein temps. C'est la version qu'on peut mettre entre les
mains d'un vrai commissariat : tout le parcours fonctionne, l'inventeur saisit son formulaire à
la main.

**Jalon B — version complète avec OCR et file d'attente** : **37 – 59 jours-homme**, soit
**9 à 15 semaines** à temps partiel, **4 à 6 semaines** à deux à plein temps.

### Ce qui ne dépend pas de nous

Ces délais courent en parallèle et peuvent devenir le vrai frein — à lancer **dès maintenant**,
sans attendre que le code soit fini :

- Contrats Mobile Money (Wave, Orange, MTN) : **compter plusieurs semaines**, parfois davantage.
- Passerelle SMS (Africa's Talking ou équivalent) : quelques jours.
- Formalités APDP-CI : plusieurs semaines.
- Convention avec le premier commissariat partenaire : imprévisible, c'est du terrain.

### Ce qui peut faire déraper l'estimation

L'OCR sur des pièces ivoiriennes réelles (photos de nuit, cartes abîmées, reflets) : la qualité
ne se sait qu'en essayant. Les contrats Mobile Money, qui peuvent bloquer le lancement même avec
un produit fini. Et notre disponibilité réelle, qui est la variable la plus incertaine des trois.

---

## 7. Ce que veut dire « prêt »

KLATA est prêt pour un pilote quand, sur un seul commissariat partenaire :

1. Une personne déclare sa perte sans compte, avec son numéro.
2. Une autre déclare la même pièce trouvée et paie ses 100 FCFA.
3. La première la retrouve à l'écran en cherchant son nom, s'inscrit, et retrouve sa déclaration
   rattachée automatiquement.
4. L'inventeur compare, accorde l'accès ; elle voit la pièce masquée, reconnaît la sienne, paie.
5. L'inventeur annonce son rendez-vous et dépose la pièce ; l'officier ouvre le dossier par son
   code, vérifie les deux identités, enregistre.
6. La propriétaire vient avec son code, l'officier vérifie nom, prénoms et lieu de naissance,
   elle scanne le QR, elle repart avec sa pièce.
7. L'inventeur voit sa récompense créditée et la retire sur son Mobile Money.

Tant qu'un seul de ces sept points ne passe pas de bout en bout avec de vraies personnes, le
produit n'est pas prêt.
