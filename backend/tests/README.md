# Architecture des Tests KLATA

Cette architecture de tests est organisée pour séparer clairement les différents niveaux de validation de l'application :

- `unit/` : Tests unitaires, isolés (modèles, signaux, algorithmes).
- `feature/` : Tests de fonctionnalités et d'intégration (API, vues complètes).
- `smoke/` : Tests de santé rapides pour vérifier que l'API répond (Sanity checks).
- `support/` : fabriques de données (`factories.py`) et scénarios partagés (`scenarios.py`).

Le fichier `feature/test_correctifs_audit.py` contient un test de non-régression par point de l'audit de septembre 2026,
et `feature/test_correctifs_audit_octobre.py` ceux de l'audit d'octobre 2026 ; `feature/test_correctifs_audit_production.py` couvre l'audit avant production (hors paiement).

Pour exécuter tous les tests (sur SQLite et paiement simulé, quel que soit le `.env` local) :
```powershell
$env:PYTHONUTF8=1; $env:DEBUG="True"; $env:PAIEMENT_MODE="simulation"; $env:DB_ENGINE="sqlite"; $env:EXPOSE_OTP="False"
.venv\Scripts\python manage.py test
```
