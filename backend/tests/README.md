# Architecture des Tests KLATA

Cette architecture de tests est organisée pour séparer clairement les différents niveaux de validation de l'application :

- `unit/` : Tests unitaires, isolés (modèles, signaux, algorithmes).
- `feature/` : Tests de fonctionnalités et d'intégration (API, vues complètes).
- `browser/` et `panther/` : Tests End-to-End via navigateur (Selenium, Playwright, etc.).
- `smoke/` : Tests de santé rapides pour vérifier que l'API répond (Sanity checks).
- `support/` : Utilitaires, Factories, et Fixtures partagés.

Pour exécuter tous les tests :
```bash
python manage.py test tests/
```
