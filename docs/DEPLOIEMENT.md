# KLATA — Déploiement : fichiers envoyés (pièces d'identité, photos)

Hébergement visé : un VPS Linux (TPE Cloud), nginx devant gunicorn, partagé pour l'instant avec un autre
projet ; plus tard un serveur dédié. Pas de stockage objet (S3) pour l'instant.

## Le principe

Tous les fichiers envoyés sont sensibles : pièces d'identité des comptes et des déclarations de perte,
photos des pièces trouvées, photos prises au dépôt, aperçus floutés.

- Ils sont écrits dans `MEDIA_ROOT`, un dossier **qu'aucun serveur web ne publie**. Il n'y a **pas** de
  `/media/`, ni en production ni en développement.
- L'API ne renvoie que des **liens signés de courte durée** :
  `https://<hôte de l'API>/api/v1/fichiers/<jeton>/`. Le jeton (`django.core.signing`, sel propre aux
  fichiers) contient le chemin du fichier et son expiration (`FICHIERS_LIEN_DUREE_SECONDES`, 600 s par défaut).
  Un lien n'est signé que pour un fichier que la personne a le droit de voir (le propriétaire qui n'a pas
  payé ne reçoit que le lien de l'aperçu flouté).
- `GET /api/v1/fichiers/<jeton>/` ne demande **pas** de connexion : une balise `<img>` ne peut pas envoyer
  l'en-tête `Authorization`, et le jeton, de courte durée, tient lieu d'autorisation. Jeton invalide,
  modifié, expiré, chemin hors de `MEDIA_ROOT` ou fichier absent : toujours la même réponse 404.
- En production, Django vérifie le jeton puis répond `X-Accel-Redirect: /fichiers-prives/<chemin>` ;
  nginx envoie le fichier depuis un emplacement `internal`, inaccessible directement.

Code : `backend/base/fichiers.py` (signature, stockage, champs) et `backend/api/fichiers.py` (la vue).

## Variables d'environnement

| Variable | Production | Rôle |
|---|---|---|
| `MEDIA_ROOT` | **obligatoire**, chemin absolu (ex. `/srv/klata/fichiers`) | Dossier des fichiers envoyés, hors de tout dossier servi par le web. Le démarrage est refusé sans elle. |
| `FICHIERS_X_ACCEL_PREFIX` | recommandé : `/fichiers-prives/` | Fait servir les fichiers par nginx. Vide : gunicorn les envoie lui-même (acceptable mais occupe un processus par photo). |
| `FICHIERS_LIEN_DUREE_SECONDES` | `600` | Durée de validité d'un lien. |
| `THROTTLE_FICHIERS` | `300/minute` | Téléchargements de photos par adresse IP. |

## Bloc nginx

Dans le `server` de l'API (même hôte que `/api/`) :

```nginx
# Aucun « location /media/ » : les fichiers envoyés ne sont jamais publiés.

# Liens signés : vérifiés par Django. Pas de journal d'accès : un jeton vaut
# une autorisation pendant sa durée de validité.
location /api/v1/fichiers/ {
    access_log off;
    proxy_pass http://unix:/run/klata/gunicorn.sock;   # même cible que location /api/
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# Servi seulement après un X-Accel-Redirect de Django, jamais directement (404).
location /fichiers-prives/ {
    internal;
    alias /srv/klata/fichiers/;          # = MEDIA_ROOT, avec la barre finale
    # nginx garde Content-Type, Content-Disposition et Cache-Control de Django,
    # mais pas ces deux en-têtes : les remettre ici.
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy no-referrer always;
    # Si le server pose Strict-Transport-Security par add_header, le répéter ici :
    # un add_header dans un location annule ceux hérités du server.
}
```

À vérifier en recette :

```bash
curl -sI https://api.exemple.ci/fichiers-prives/pieces_identite/x.jpg   # 404 (internal)
curl -sI https://api.exemple.ci/media/pieces_identite/x.jpg             # 404 (rien de publié)
curl -sI "<lien renvoyé par l'API>"                                     # 200, image/jpeg, Cache-Control: private
# Le même lien, 10 minutes plus tard : 404
```

Gunicorn : ne pas activer `--access-logfile` (ou l'envoyer dans un fichier lisible par l'équipe seule) :
il contiendrait aussi les jetons.

## Droits Unix (serveur partagé)

Gunicorn et `lancer_taches` tournent sous un compte dédié (ex. `klata`) ; nginx sous `www-data`.
Le dossier doit être lisible par ces deux comptes, et par aucun autre compte du serveur.

```bash
sudo install -d -o klata -g www-data -m 0750 /srv/klata
sudo install -d -o klata -g www-data -m 2750 /srv/klata/fichiers   # setgid : les sous-dossiers gardent le groupe www-data
```

- Django crée les fichiers en `0640` et les dossiers en `0750` (`FILE_UPLOAD_PERMISSIONS`,
  `FILE_UPLOAD_DIRECTORY_PERMISSIONS`) ; avec le setgid, leur groupe est `www-data` : nginx lit, les autres non.
- Dans l'unité systemd de gunicorn et de `lancer_taches` : `User=klata`, `UMask=0027`.
- **Limite du serveur partagé** : tout programme qui tourne sous `www-data` peut lire ces fichiers. L'autre
  projet ne doit pas exécuter de code sous `www-data` (PHP-FPM, CGI…) : lui donner son propre compte. Sur
  le serveur dédié, la question disparaît.
- `MEDIA_ROOT` ne doit pas être sous la racine d'un site (`root` d'un autre `server`), ni sous `STATIC_ROOT`.
- Sauvegardes : `MEDIA_ROOT` est sauvegardé avec la base, chiffré (ce sont des pièces d'identité).

## Migrer les fichiers existants

Si des photos existent déjà dans `backend/media/` : les déplacer vers `MEDIA_ROOT` en gardant
l'arborescence (`pieces_identite/`, `documents_trouves/`, `photos_depot/`, `apercus/`), puis appliquer les
droits ci-dessus (`chown -R klata:www-data`, `chmod -R u=rwX,g=rX,o=`). Les chemins en base sont relatifs :
rien à changer en base.
