"""
maintenance.py — Registre des incohérences détectées dans KLATA.

Chaque entrée documente un écart entre le comportement attendu et le
comportement réel, avec la preuve du test qui l'a révélé. Les corrections
sont à faire dans le code (backend et/ou frontend), pas ici.

Dernière mise à jour : 2026-10-08
"""

INCOHERENCES = [
    {
        "id": "INC-001",
        "titre": "Nom du propriétaire accepté sans être un vrai nom",
        "gravite": "haute",
        "cote": "backend + frontend",
        "fichiers": [
            "backend/document/serializers/perdu_serializer.py",
            "backend/document/serializers/trouver_serializer.py",
            "frontend/src/components/DeclarationForm.tsx",
        ],
        "probleme": (
            "Le champ nom (nom_proprietaire / nom_sur_document) n'est validé que sur "
            "la longueur (>= 3 caractères). Un nom comme « HHHHH » ou « Kouame » "
            "(un seul mot) est accepté et crée une déclaration."
        ),
        "preuve": (
            "POST /api/v1/document/pertes/ avec nom_proprietaire='HHHHH' -> 201 créé "
            "(id=2, référence PER-X762G3). Avec nom_proprietaire='Kouame' -> 201 créé "
            "(id=3, référence PER-TWQJ4U)."
        ),
        "attendu": (
            "Le nom doit contenir au moins deux mots (nom + prénom) et uniquement "
            "des lettres, espaces, tirets et apostrophes. Le frontend a déjà "
            "nomComplet() dans frontend/src/api/recherche.ts à réutiliser."
        ),
        "correction": (
            "Backend : renforcer validate_nom_proprietaire (perdu_serializer.py) et "
            "validate_nom_sur_document (trouver_serializer.py) : au moins 2 mots, "
            "lettres accentuées autorisées, pas de chiffres ni de symboles. "
            "Frontend : appliquer la même règle dans DeclarationForm.tsx."
        ),
    },
    {
        "id": "INC-002",
        "titre": "Lieu de naissance accepté sans aucune validation",
        "gravite": "moyenne",
        "cote": "backend + frontend",
        "fichiers": [
            "backend/document/serializers/perdu_serializer.py",
            "frontend/src/components/DeclarationForm.tsx",
        ],
        "probleme": (
            "Le champ lieu_naissance n'a aucune validation : ni longueur minimale, "
            "ni contenu. N'importe quelle chaîne est acceptée."
        ),
        "preuve": (
            "POST /api/v1/document/pertes/ avec lieu_naissance='zzzzzz' -> 201 créé "
            "(id=2). Avec lieu_naissance='!!!???' -> 201 créé (id=3)."
        ),
        "attendu": (
            "Le lieu de naissance doit contenir au moins 2 caractères et uniquement "
            "des lettres, espaces, tirets et apostrophes (ex. « Bouaké », "
            "« Abidjan-Plateau »)."
        ),
        "correction": (
            "Backend : ajouter validate_lieu_naissance dans perdu_serializer.py. "
            "Frontend : valider birthPlace dans DeclarationForm.tsx (étape 1, CNI)."
        ),
    },
    {
        "id": "INC-003",
        "titre": "Lieu de découverte accepté sans aucune validation",
        "gravite": "moyenne",
        "cote": "backend + frontend",
        "fichiers": [
            "backend/document/serializers/trouver_serializer.py",
            "frontend/src/components/DeclarationForm.tsx",
        ],
        "probleme": (
            "Le champ lieu_decouverte n'a aucune validation, comme lieu_naissance. "
            "Le formulaire « J'ai trouvé un document » accepte n'importe quoi."
        ),
        "preuve": (
            "Même logique que INC-002 : aucun validateur sur lieu_decouverte dans "
            "trouver_serializer.py, et le frontend ne vérifie que non-vide "
            "(DeclarationForm.tsx, étape 2)."
        ),
        "attendu": (
            "Le lieu de découverte doit contenir au moins 2 caractères et uniquement "
            "des lettres, espaces, tirets et apostrophes."
        ),
        "correction": (
            "Backend : ajouter validate_lieu_decouverte dans trouver_serializer.py. "
            "Frontend : valider place dans DeclarationForm.tsx (étape 2)."
        ),
    },
    {
        "id": "INC-004",
        "titre": "Base PostgreSQL désynchronisée des migrations (colonnes type_compte manquantes)",
        "gravite": "critique",
        "cote": "base de données",
        "fichiers": [
            "backend/compte/models/compte.py",
            "backend/compte/models/code_otp.py",
            "backend/compte/migrations/0005_codes_otp.py",
        ],
        "probleme": (
            "Les tables compte_codeotp et compte_compte n'avaient pas la colonne "
            "type_compte alors que les modèles et la migration 0005_codes_otp la "
            "déclarent. Toute tentative d'envoi ou de vérification de code OTP "
            "échouait en 500 (ProgrammingError)."
        ),
        "preuve": (
            "POST /api/v1/compte/otp/envoyer/ -> 500 « la colonne compte_codeotp."
            "type_compte n'existe pas ». POST /api/v1/compte/otp/verifier/ -> 500 "
            "« la colonne compte_compte.type_compte n'existe pas »."
        ),
        "attendu": (
            "La base doit être alignée sur les migrations. Corrigé en local par "
            "ALTER TABLE (colonnes ajoutées), mais la cause racine (migration "
            "modifiée après application) reste à traiter proprement."
        ),
        "correction": (
            "Recréer la base depuis les migrations (python manage.py migrate --run-syncdb "
            "sur une base vide) ou générer une migration de rattrapage. Vérifier "
            "que makemigrations --check ne détecte rien APRÈS alignement."
        ),
    },
    {
        "id": "INC-005",
        "titre": "Champ type_compte vestigiel dans le backend",
        "gravite": "basse",
        "cote": "backend",
        "fichiers": [
            "backend/compte/models/compte.py",
            "backend/compte/serializers/compte_serializer.py",
            "backend/compte/serializers/otp_serializer.py",
            "backend/compte/viewsets/otp_viewset.py",
            "backend/compte/admin/admin.py",
            "backend/compte/otp.py",
            "backend/compte/models/code_otp.py",
        ],
        "probleme": (
            "La roadmap (FEUILLE_DE_ROUTE.md, Chantier 2 « compte unique ») prévoit "
            "la suppression de type_compte, mais le champ reste partout côté "
            "backend. Le frontend ne l'envoie plus (seulement telephone), donc "
            "inoffensif, mais il a déjà cassé l'authentification (voir INC-004)."
        ),
        "preuve": (
            "grep type_compte -> présent dans 7 fichiers backend. Le frontend "
            "n'envoie que {telephone} à /compte/otp/envoyer/."
        ),
        "attendu": (
            "Supprimer type_compte du modèle, des serializers, de l'OTP et de "
            "l'admin, avec une migration de suppression."
        ),
        "correction": (
            "Chantier 2 de la roadmap : retirer le champ et régénérer les migrations."
        ),
    },
    {
        "id": "INC-006",
        "titre": "Doublon 'is_staff' dans CompteSerializer",
        "gravite": "basse",
        "cote": "backend",
        "fichiers": [
            "backend/compte/serializers/compte_serializer.py",
        ],
        "probleme": (
            "Le champ 'is_staff' apparaît deux fois dans la liste fields du "
            "CompteSerializer. Sans effet fonctionnel (Django déduplique), mais "
            "c'est une incohérence de code."
        ),
        "preuve": "Lecture du fichier : lignes 27-28, 'is_staff' en double.",
        "attendu": "Une seule occurrence de 'is_staff' dans fields.",
        "correction": "Supprimer la ligne dupliquée.",
    },
    {
        "id": "INC-007",
        "titre": "Section « Découverte » du détail de dépôt affiche des valeurs erronées",
        "gravite": "moyenne",
        "cote": "backend + frontend",
        "fichiers": [
            "backend/commissariat/serializers/commissariat_serializers.py",
            "frontend/src/api/conversion.ts",
            "frontend/src/components/commissariat/DepositDetail.tsx",
        ],
        "probleme": (
            "DepositDetail.tsx affiche « Lieu » et « Date » de découverte, mais "
            "DepotSerializer n'expose pas lieu_decouverte/date_decouverte. "
            "conversion.ts compense avec foundPlace='' et foundDate=date_depot : "
            "le lieu est vide et la date affichée est celle du dépôt, pas de la "
            "découverte."
        ),
        "preuve": (
            "conversion.ts versDepot() : foundPlace: '', foundDate: depot.date_depot. "
            "DepotSerializer : pas de champ lieu_decouverte/date_decouverte."
        ),
        "attendu": (
            "Afficher le vrai lieu et la vraie date de découverte (disponibles via "
            "dossier.declaration_decouverte)."
        ),
        "correction": (
            "Backend : ajouter lieu_decouverte et date_decouverte (SerializerMethodField) "
            "dans DepotSerializer. Frontend : mapper depot.lieu_decouverte et "
            "depot.date_decouverte dans versDepot()."
        ),
    },
    {
        "id": "INC-008",
        "titre": "FEUILLE_DE_ROUTE.md obsolète sur plusieurs points",
        "gravite": "basse",
        "cote": "documentation",
        "fichiers": [
            "FEUILLE_DE_ROUTE.md",
        ],
        "probleme": (
            "La roadmap affirme que le backend ne démarre pas (erreur telephone = "
            "forms.CharField) et que le matching crée directement une transaction. "
            "Les deux sont faux : le backend démarre (python manage.py check -> 0 "
            "problème) et le matching ne fait que notifier."
        ),
        "preuve": (
            "python manage.py check -> « System check identified no issues ». "
            "document/signals.py : les signaux post_save appellent rapprocher_perte/"
            "rapprocher_decouverte qui ne créent pas de transaction."
        ),
        "attendu": "Mettre à jour la roadmap pour refléter l'état réel du code.",
        "correction": "Réécrire les sections concernées de FEUILLE_DE_ROUTE.md.",
    },
]


def afficher():
    """Affiche le registre des incohérences dans la console."""
    for inc in INCOHERENCES:
        print(f"[{inc['id']}] ({inc['gravite'].upper()}) {inc['titre']}")
        print(f"  Fichiers : {', '.join(inc['fichiers'])}")
        print(f"  Problème : {inc['probleme']}")
        print(f"  Preuve   : {inc['preuve']}")
        print()


if __name__ == "__main__":
    afficher()