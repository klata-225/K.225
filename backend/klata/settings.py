"""
Configuration Django du projet KLATA.

Toute valeur sensible ou dépendante de l'environnement est lue depuis
les variables d'environnement (fichier .env en local, voir .env.example).
"""
import os
import sys
from datetime import timedelta
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_bool(nom, defaut=False):
    return os.environ.get(nom, str(defaut)).strip().lower() in ('1', 'true', 'yes', 'on')


def env_list(nom, defaut=''):
    return [v.strip() for v in os.environ.get(nom, defaut).split(',') if v.strip()]


TESTING = len(sys.argv) > 1 and sys.argv[1] == 'test'

DEBUG = env_bool('DEBUG', False)

SECRET_KEY = os.environ.get('SECRET_KEY', '')
if not SECRET_KEY:
    if DEBUG or TESTING:
        # Clé de développement uniquement : jamais utilisée en production.
        SECRET_KEY = 'dev-insecure-klata-key-ne-pas-utiliser-en-production'
    else:
        raise ImproperlyConfigured("SECRET_KEY doit être défini dans l'environnement (.env).")

ALLOWED_HOSTS = env_list('ALLOWED_HOSTS', 'localhost,127.0.0.1')

# Clés Fernet des données sensibles (numéros de pièce), séparées par des virgules :
# la première chiffre, toutes déchiffrent. Générer : python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
CHIFFREMENT_CLES = os.environ.get('CHIFFREMENT_CLES', '')
# Clé des empreintes de rapprochement (numéros de pièce), séparée des clés de
# chiffrement : la rotation de CHIFFREMENT_CLES ne change plus les empreintes.
# Absente : dérivée de la première clé de CHIFFREMENT_CLES (comportement d'origine).
# Pour une base existante, la valeur qui garde les mêmes empreintes est la
# première clé actuelle de CHIFFREMENT_CLES (voir base/chiffrement.py).
EMPREINTE_CLE = os.environ.get('EMPREINTE_CLE', '')
# Données personnelles des dossiers terminés effacées après ce délai (commande purger_donnees)
DUREE_CONSERVATION_JOURS = int(os.environ.get('DUREE_CONSERVATION_JOURS', '365'))
# Perte restée sans suite : close et purgée après N jours, avec un avertissement avant
PERTE_DUREE_MAX_JOURS = int(os.environ.get('PERTE_DUREE_MAX_JOURS', '365'))
PERTE_AVERTISSEMENT_JOURS = int(os.environ.get('PERTE_AVERTISSEMENT_JOURS', '15'))
if not 0 < PERTE_AVERTISSEMENT_JOURS < PERTE_DUREE_MAX_JOURS:
    raise ImproperlyConfigured("PERTE_AVERTISSEMENT_JOURS doit être positif et inférieur à PERTE_DUREE_MAX_JOURS.")
# Version des conditions d'utilisation en vigueur : la changer fait redemander l'accord
CGU_VERSION = os.environ.get('CGU_VERSION', '2026-10').strip()
# Chemin de l'administration Django (obligatoire et différent de admin/ en production)
ADMIN_URL = (os.environ.get('ADMIN_URL', '').strip().strip('/') or 'admin') + '/'
# Santé (GET /api/v1/sante/) : tâches de fond en retard sans battement depuis N minutes
SANTE_TACHES_RETARD_MINUTES = int(os.environ.get('SANTE_TACHES_RETARD_MINUTES', '10'))
# Secret du déclencheur des tâches de fond (POST /api/v1/taches/), pour un hébergement sans
# processus permanent (Vercel) : un planificateur externe appelle l'adresse avec
# « Authorization: Bearer <secret> ». Vide : l'adresse n'existe pas (404).
TACHES_SECRET = os.environ.get('TACHES_SECRET', '').strip()
# Plus grande image acceptée, en millions de pixels (protection mémoire au réencodage)
MAX_UPLOAD_IMAGE_MPX = int(os.environ.get('MAX_UPLOAD_IMAGE_MPX', '40'))


# Application definition

INSTALLED_APPS = [
    # Thème du back-office (avant django.contrib.admin)
    'unfold',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # installed rest framework
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'drf_yasg',
    #installed apps
    'base.apps.BaseConfig',
    'document.apps.DocumentConfig',
    'api.apps.ApiConfig',
    'compte.apps.CompteConfig',
    'transaction.apps.TransactionConfig',
    'notification.apps.NotificationConfig',
    'commissariat.apps.CommissariatConfig',
    'localisation.apps.LocalisationConfig',
    'temoignage.apps.TemoignageConfig',
]

MIDDLEWARE = [
    'base.journal.IdentifiantRequeteMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'klata.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        # Gabarits du projet en premier : tableau de bord du back-office
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'klata.wsgi.application'


# Database
# SQLite par défaut ; PostgreSQL (recommandé en production) si DB_ENGINE=postgresql ; MySQL si DB_ENGINE=mysql.

# DATABASE_URL (postgresql://utilisateur:motdepasse@hôte/base?sslmode=require), fournie par
# les hébergeurs (Neon, Vercel), remplace DB_NAME, DB_USER, DB_PASSWORD, DB_HOST et DB_PORT.
DATABASE_URL = os.environ.get('DATABASE_URL', '').strip()
DB_ENGINE = os.environ.get('DB_ENGINE', 'postgresql' if DATABASE_URL else 'sqlite').strip().lower()


def base_depuis_url(url, conn_max_age=60):
    """Réglage Django d'une base PostgreSQL décrite par une adresse postgresql://."""
    from urllib.parse import parse_qsl, unquote, urlsplit
    morceaux = urlsplit(url)
    if morceaux.scheme not in ('postgres', 'postgresql'):
        raise ImproperlyConfigured("DATABASE_URL doit commencer par postgresql:// (ou postgres://).")
    hote = morceaux.hostname or ''
    reglage = {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': unquote(morceaux.path.lstrip('/')),
        'USER': unquote(morceaux.username or ''),
        'PASSWORD': unquote(morceaux.password or ''),
        'HOST': hote,
        'PORT': str(morceaux.port or 5432),
        'CONN_MAX_AGE': conn_max_age,
        'CONN_HEALTH_CHECKS': True,
        # Paramètres de l'adresse (sslmode=require, channel_binding...) transmis tels quels
        'OPTIONS': dict(parse_qsl(morceaux.query)),
    }
    # Connexion par un répartiteur en mode transaction (Neon « -pooler ») : pas de curseur côté serveur
    if '-pooler' in hote or env_bool('DB_DISABLE_SERVER_SIDE_CURSORS', False):
        reglage['DISABLE_SERVER_SIDE_CURSORS'] = True
    return reglage


if DB_ENGINE in ('postgres', 'postgresql') and DATABASE_URL:
    DATABASES = {'default': base_depuis_url(DATABASE_URL, int(os.environ.get('DB_CONN_MAX_AGE', '60')))}
elif DB_ENGINE in ('postgres', 'postgresql'):
    # Recommandé en production : verrous fiables pour les paiements (pip install "psycopg[binary]")
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': os.environ.get('DB_NAME', 'klata'),
            'USER': os.environ.get('DB_USER', 'klata'),
            'PASSWORD': os.environ.get('DB_PASSWORD', ''),
            'HOST': os.environ.get('DB_HOST', '127.0.0.1'),
            'PORT': os.environ.get('DB_PORT', '5432'),
            'CONN_MAX_AGE': int(os.environ.get('DB_CONN_MAX_AGE', '60')),
            'CONN_HEALTH_CHECKS': True,
        }
    }
elif DB_ENGINE == 'mysql':
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.mysql',
            'NAME': os.environ.get('DB_NAME', 'klata'),
            'USER': os.environ.get('DB_USER', 'root'),
            'PASSWORD': os.environ.get('DB_PASSWORD', ''),
            'HOST': os.environ.get('DB_HOST', '127.0.0.1'),
            'PORT': os.environ.get('DB_PORT', '3306'),
            'OPTIONS': {
                'charset': 'utf8mb4',
                'init_command': "SET sql_mode='STRICT_TRANS_TABLES'",
            },
        }
    }
elif DB_ENGINE == 'sqlite':
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': os.environ.get('DB_NAME') or BASE_DIR / 'db.sqlite3',
        }
    }
else:
    raise ImproperlyConfigured(
        f"DB_ENGINE inconnu : {DB_ENGINE!r}. Attendu : 'sqlite', 'postgresql' ou 'mysql' "
        "(le mot court, pas le chemin Django)."
    )

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'


# Cache (limites de débit, compteurs) : Redis en production pour que tous les
# processus du serveur partagent les mêmes compteurs.
REDIS_URL = os.environ.get('REDIS_URL', '')
if REDIS_URL:
    CACHES = {'default': {'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': REDIS_URL}}
else:
    CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}


# Password validation

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization

LANGUAGE_CODE = 'fr-fr'

TIME_ZONE = 'Africa/Abidjan'

USE_I18N = True

USE_TZ = True


# Static & media files

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / "staticfiles"

# Fichiers envoyés (pièces d'identité, photos) : jamais publiés par le serveur web.
# MEDIA_ROOT est un dossier hors de tout dossier servi (obligatoire en production,
# chemin absolu) ; ils ne sont lisibles que par lien signé, /api/v1/fichiers/<jeton>/
# (base/fichiers.py). MEDIA_URL n'est utilisé par aucune adresse.
MEDIA_URL = '/media/'
MEDIA_ROOT = Path(os.environ.get('MEDIA_ROOT', '').strip() or BASE_DIR / "media")
# STOCKAGE_FICHIERS=disque (par défaut) : dans MEDIA_ROOT. STOCKAGE_FICHIERS=base : dans la base
# de données (base/stockage_base.py), pour un hébergement sans disque durable (Vercel).
STOCKAGE_FICHIERS = os.environ.get('STOCKAGE_FICHIERS', 'disque').strip().lower()
if STOCKAGE_FICHIERS not in ('disque', 'base'):
    raise ImproperlyConfigured("STOCKAGE_FICHIERS doit valoir « disque » ou « base ».")
STORAGES = {
    'default': {'BACKEND': 'base.stockage_base.StockageBase' if STOCKAGE_FICHIERS == 'base'
                else 'base.fichiers.StockagePrive'},
    'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'},
}
# Fichiers lisibles par le propriétaire (gunicorn) et son groupe (nginx), jamais par les
# autres comptes du serveur (Django crée sinon les fichiers envoyés en 0644)
FILE_UPLOAD_PERMISSIONS = 0o640
FILE_UPLOAD_DIRECTORY_PERMISSIONS = 0o750
# Durée de validité d'un lien signé vers un fichier envoyé
FICHIERS_LIEN_DUREE_SECONDES = int(os.environ.get('FICHIERS_LIEN_DUREE_SECONDES', '600'))
# Préfixe de l'emplacement nginx `internal` qui sert MEDIA_ROOT (ex. /fichiers-prives/) :
# Django vérifie le lien et nginx envoie le fichier (X-Accel-Redirect). Vide : Django l'envoie lui-même.
FICHIERS_X_ACCEL_PREFIX = os.environ.get('FICHIERS_X_ACCEL_PREFIX', '').strip()

# Taille maximale d'une image téléversée (pièce d'identité, photo de document)
MAX_UPLOAD_IMAGE_MB = int(os.environ.get('MAX_UPLOAD_IMAGE_MB', '5'))
DATA_UPLOAD_MAX_MEMORY_SIZE = (MAX_UPLOAD_IMAGE_MB * 2 + 1) * 1024 * 1024

AUTH_USER_MODEL = 'compte.Compte'


# Django REST Framework

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': os.environ.get('THROTTLE_ANON', '30/minute'),
        'lecture_publique': os.environ.get('THROTTLE_LECTURE_PUBLIQUE', '600/minute'),
        'user': os.environ.get('THROTTLE_USER', '120/minute'),
        'otp_burst': os.environ.get('THROTTLE_OTP', '5/minute'),
        # Connexion des agents au guichet (matricule + mot de passe), par adresse IP
        'connexion_agent': os.environ.get('THROTTLE_CONNEXION_AGENT', '10/minute'),
        'recherche': os.environ.get('THROTTLE_RECHERCHE', '10/minute'),
        'declaration_anonyme': os.environ.get('THROTTLE_DECLARATION_ANONYME', '5/hour'),
        'webhook': os.environ.get('THROTTLE_WEBHOOK', '120/minute'),
        # Photos servies par lien signé (base/fichiers.py), par adresse IP
        'fichiers': os.environ.get('THROTTLE_FICHIERS', '300/minute'),
    },
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
    'EXCEPTION_HANDLER': 'base.exceptions.klata_exception_handler',
    # Nombre de proxys de confiance devant l'application (un seul nginx = 1 ;
    # nginx derrière un équilibreur de charge = 2). À 0, l'adresse est celle de
    # la connexion (REMOTE_ADDR). Obligatoire en production (DEBUG=False) : une
    # valeur trop grande laisse un client choisir son adresse via X-Forwarded-For
    # et contourner les limites de débit ; trop petite, tout le monde partage
    # l'adresse du proxy et la même limite.
    'NUM_PROXIES': int(os.environ.get('NUM_PROXIES', '0')),
}

if TESTING:
    # Les tests appellent l'API en rafale : pas de limitation de débit.
    REST_FRAMEWORK['DEFAULT_THROTTLE_CLASSES'] = []

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
}

CORS_ALLOWED_ORIGINS = env_list('CORS_ALLOWED_ORIGINS', 'http://localhost:3000,http://127.0.0.1:3000')

SWAGGER_ENABLED = env_bool('SWAGGER_ENABLED', DEBUG)
SWAGGER_SETTINGS = {
    'SECURITY_DEFINITIONS': {
        'Bearer': {'type': 'apiKey', 'name': 'Authorization', 'in': 'header'},
    },
    'USE_SESSION_AUTH': False,
    'DEFAULT_AUTO_SCHEMA_CLASS': 'base.swagger.KlataAutoSchema',
    'DEFAULT_INFO': 'base.swagger.INFO',
}


# OTP & SMS

OTP_LONGUEUR = 6
OTP_VALIDITE_MINUTES = int(os.environ.get('OTP_VALIDITE_MINUTES', '5'))
OTP_TENTATIVES_MAX = int(os.environ.get('OTP_TENTATIVES_MAX', '5'))
OTP_DELAI_RENVOI_SECONDES = int(os.environ.get('OTP_DELAI_RENVOI_SECONDES', '60'))
# Par numéro, sur 24 h : codes envoyés, puis essais faux avant blocage
OTP_ENVOIS_MAX_24H = int(os.environ.get('OTP_ENVOIS_MAX_24H', '5'))
OTP_ECHECS_MAX_24H = int(os.environ.get('OTP_ECHECS_MAX_24H', '15'))
# Plafond global de codes envoyés par heure (budget SMS)
SMS_OTP_MAX_PAR_HEURE = int(os.environ.get('SMS_OTP_MAX_PAR_HEURE', '500'))
# Renvoie le code dans la réponse HTTP : uniquement pour le développement,
# ignoré si DEBUG est désactivé.
EXPOSE_OTP = env_bool('EXPOSE_OTP', False) and DEBUG
# Démonstration privée, en attendant un fournisseur SMS : seuls ces numéros (séparés par des
# virgules) peuvent demander un code, et le code leur est affiché à l'écran au lieu d'un SMS.
# Tout autre numéro est refusé. Vide : fonctionnement normal (code par SMS uniquement).
DEMO_NUMEROS = env_list('DEMO_NUMEROS', '')

# Connexion des agents au guichet : essais faux de suite avant blocage du matricule,
# et durée du blocage
AGENT_CONNEXION_ECHECS_MAX = int(os.environ.get('AGENT_CONNEXION_ECHECS_MAX', '5'))
AGENT_CONNEXION_BLOCAGE_MINUTES = int(os.environ.get('AGENT_CONNEXION_BLOCAGE_MINUTES', '15'))

# 'console' : écrit les SMS dans les logs ; 'africastalking' : envoi réel.
SMS_BACKEND = os.environ.get('SMS_BACKEND', 'console').strip().lower()
AFRICASTALKING_USERNAME = os.environ.get('AFRICASTALKING_USERNAME', '')
AFRICASTALKING_API_KEY = os.environ.get('AFRICASTALKING_API_KEY', '')
AFRICASTALKING_SENDER_ID = os.environ.get('AFRICASTALKING_SENDER_ID', '')


# Paiement

# 'simulation' : liens factices, confirmés par la route de simulation (développement
# et tests) ; 'jeko' : API Jèko (transaction/jeko.py).
PAIEMENT_MODE = os.environ.get('PAIEMENT_MODE', 'simulation').strip().lower()
# Adresse publique du site : le payeur y revient après le paiement (HTTPS en production)
SITE_URL = os.environ.get('SITE_URL', 'http://localhost:3000').strip()
# Jèko : Dashboard Business > Paramètres > API & Webhooks
JEKO_API_URL = os.environ.get('JEKO_API_URL', 'https://api.jeko.africa/partner_api').strip()
JEKO_API_KEY = os.environ.get('JEKO_API_KEY', '').strip()
JEKO_API_KEY_ID = os.environ.get('JEKO_API_KEY_ID', '').strip()
JEKO_STORE_ID = os.environ.get('JEKO_STORE_ID', '').strip()
JEKO_WEBHOOK_SECRET = os.environ.get('JEKO_WEBHOOK_SECRET', '').strip()
JEKO_DELAI_SECONDES = int(os.environ.get('JEKO_DELAI_SECONDES', '15'))
# Ancien webhook à jeton partagé : ne sert plus qu'aux tests (notifications simulées)
GENIUS_PAY_WEBHOOK_TOKEN = os.environ.get('GENIUS_PAY_WEBHOOK_TOKEN', '')
FRAIS_DECLARATION_FCFA = int(os.environ.get('FRAIS_DECLARATION_FCFA', '100'))
# Demandes d'accès sans réponse qu'une personne peut avoir en même temps
RECLAMATIONS_EN_ATTENTE_MAX = int(os.environ.get('RECLAMATIONS_EN_ATTENTE_MAX', '5'))

# Commissariat
# Délai pour déposer la pièce après le paiement, et rappel avant l'échéance
DELAI_DEPOT_HEURES = int(os.environ.get('DELAI_DEPOT_HEURES', '48'))
RAPPEL_DEPOT_HEURES = int(os.environ.get('RAPPEL_DEPOT_HEURES', '12'))
# Délai pour payer après l'accord de la personne qui a trouvé la pièce
DELAI_PAIEMENT_HEURES = int(os.environ.get('DELAI_PAIEMENT_HEURES', '72'))
# Rappel au propriétaire dont la pièce attend au commissariat depuis N jours
RAPPEL_RETRAIT_JOURS = int(os.environ.get('RAPPEL_RETRAIT_JOURS', '7'))
# Un lien de paiement récent est réutilisé au lieu d'en créer un autre (double clic)
LIEN_PAIEMENT_VALIDITE_MINUTES = int(os.environ.get('LIEN_PAIEMENT_VALIDITE_MINUTES', '30'))
# Réclamations (y compris annulées) qu'une personne peut faire sur 24 h
RECLAMATIONS_PAR_JOUR_MAX = int(os.environ.get('RECLAMATIONS_PAR_JOUR_MAX', '5'))
# Une pièce trouvée n'est publiée qu'une fois ses frais d'annonce payés
FRAIS_DECLARATION_OBLIGATOIRES = env_bool('FRAIS_DECLARATION_OBLIGATOIRES', True)
# Pack multi-documents : même propriétaire, même personne qui a trouvé les pièces
# Réponse de la personne qui a trouvé la pièce à une demande d'accès : relance, puis libération
RELANCE_ACCES_HEURES = int(os.environ.get('RELANCE_ACCES_HEURES', '24'))
DELAI_REPONSE_ACCES_HEURES = int(os.environ.get('DELAI_REPONSE_ACCES_HEURES', '48'))
# Pièces jamais réclamées : annonce close et invitation à remettre la pièce aux autorités
DECOUVERTE_DUREE_MAX_JOURS = int(os.environ.get('DECOUVERTE_DUREE_MAX_JOURS', '180'))
# Pièce déclarée sans que les frais d'annonce soient payés : une relance après N heures
RELANCE_FRAIS_HEURES = int(os.environ.get('RELANCE_FRAIS_HEURES', '24'))
# Pourboire facultatif ajouté par le propriétaire, versé en entier à la personne qui a trouvé la pièce
POURBOIRE_MAX = int(os.environ.get('POURBOIRE_MAX', '5000'))
# Recherche tolérante : similarité minimale des noms (0 à 1) quand le type est précisé
RECHERCHE_SEUIL_APPROCHANT = float(os.environ.get('RECHERCHE_SEUIL_APPROCHANT', '0.85'))


def config_pack(environ):
    """
    Lit et valide la règle du pack (FCFA entiers, taux en pourcentage) : refuse
    le démarrage plutôt que d'appliquer une règle fausse ou d'ignorer une
    ancienne variable.
    """
    anciennes = [nom for nom in ('PACK_COMMISSION_TAUX', 'PACK_PART_POLICE_TAUX', 'PACK_PRIX', 'PACK_PART_POLICE',
                                 'PACK_COMMISSION_KLATA') if nom in environ]
    if anciennes:
        raise ImproperlyConfigured(
            f"{', '.join(anciennes)} ne sont plus lues : le pack coûte la somme des prix en pack de ses pièces "
            f"(réglés par type de document), plafonnée à PACK_PLAFOND, répartie selon PACK_TAUX_POLICE et "
            f"PACK_TAUX_KLATA. Retirez-les de l'environnement."
        )
    valeurs = {}
    for nom, defaut in (('PACK_MIN_DOCUMENTS', '2'), ('PACK_PLAFOND', '15000'), ('PACK_TAUX_POLICE', '10'),
                        ('PACK_TAUX_KLATA', '10')):
        try:
            valeurs[nom] = int(environ.get(nom, defaut))
        except ValueError:
            raise ImproperlyConfigured(f"{nom} doit être un nombre entier.") from None
    if valeurs['PACK_MIN_DOCUMENTS'] < 2:
        raise ImproperlyConfigured("PACK_MIN_DOCUMENTS doit valoir au moins 2.")
    if valeurs['PACK_PLAFOND'] <= 0:
        raise ImproperlyConfigured("PACK_PLAFOND doit être un entier positif.")
    if min(valeurs['PACK_TAUX_POLICE'], valeurs['PACK_TAUX_KLATA']) < 0             or valeurs['PACK_TAUX_POLICE'] + valeurs['PACK_TAUX_KLATA'] > 100:
        raise ImproperlyConfigured("PACK_TAUX_POLICE + PACK_TAUX_KLATA ne peuvent pas dépasser 100.")
    return valeurs


# Pack : dès 2 pièces d'un même propriétaire trouvées par une même personne.
# Prix = somme des prix en pack des pièces (TypeDocument.prix_pack), jamais plus de
# 15 000 FCFA ; 10 % à la police, 10 % à KLATA, le reste (80 %) à l'inventeur.
_regle_pack = config_pack(os.environ)
PACK_MIN_DOCUMENTS = _regle_pack['PACK_MIN_DOCUMENTS']
PACK_PLAFOND = _regle_pack['PACK_PLAFOND']
PACK_TAUX_POLICE = _regle_pack['PACK_TAUX_POLICE']
PACK_TAUX_KLATA = _regle_pack['PACK_TAUX_KLATA']
# Retraits Mobile Money : montant minimum
RETRAIT_MINIMUM = int(os.environ.get('RETRAIT_MINIMUM', '500'))
# Durée de validité du QR code de décharge présenté au guichet
DECHARGE_VALIDITE_MINUTES = int(os.environ.get('DECHARGE_VALIDITE_MINUTES', '10'))
# Codes inconnus qu'un agent peut saisir par heure avant d'être bloqué
GUICHET_ECHECS_MAX_HEURE = int(os.environ.get('GUICHET_ECHECS_MAX_HEURE', '20'))


# Sécurité en production

def verifier_config_production(environ):
    """
    Refuse le démarrage en production (DEBUG=False) plutôt que de tourner avec
    une configuration dangereuse. Lit `environ` avec les mêmes valeurs par défaut
    que ci-dessus, pour pouvoir être testée sans relancer Django.
    """
    def valeur(nom, defaut=''):
        return environ.get(nom, defaut).strip()

    if valeur('PAIEMENT_MODE', 'simulation').lower() != 'jeko':
        raise ImproperlyConfigured("PAIEMENT_MODE doit valoir « jeko » en production (la simulation y est interdite).")
    for nom in ('JEKO_API_KEY', 'JEKO_API_KEY_ID', 'JEKO_STORE_ID', 'JEKO_WEBHOOK_SECRET'):
        if not valeur(nom):
            raise ImproperlyConfigured(f"{nom} doit être défini en production (paiements Jèko).")
    if not valeur('SITE_URL').startswith('https://'):
        raise ImproperlyConfigured("SITE_URL doit être l'adresse HTTPS du site en production (retour après paiement).")
    if not valeur('REDIS_URL'):
        raise ImproperlyConfigured("REDIS_URL doit être défini en production (limites de débit partagées).")
    if not valeur('CHIFFREMENT_CLES'):
        raise ImproperlyConfigured("CHIFFREMENT_CLES doit être défini en production (numéros de pièce chiffrés).")
    if valeur('SMS_BACKEND', 'console').lower() == 'console' and not valeur('DEMO_NUMEROS'):
        raise ImproperlyConfigured(
            "SMS_BACKEND=console est interdit en production : les SMS ne partiraient pas. "
            "Utilisez SMS_BACKEND=africastalking (ou DEMO_NUMEROS pour une démonstration privée)."
        )
    if not valeur('NUM_PROXIES'):
        raise ImproperlyConfigured(
            "NUM_PROXIES doit être défini en production : nombre de proxys de confiance devant l'application "
            "(1 derrière un seul nginx, 0 sans proxy). Une valeur fausse fausse les limites de débit par adresse IP."
        )
    if valeur('ADMIN_URL').strip('/') in ('', 'admin'):
        raise ImproperlyConfigured(
            "ADMIN_URL doit être défini en production avec un chemin propre (ex. gestion-k7q2/), "
            "différent de admin/."
        )
    if valeur('TACHES_SECRET') and len(valeur('TACHES_SECRET')) < 32:
        raise ImproperlyConfigured("TACHES_SECRET doit faire au moins 32 caractères (secret aléatoire).")
    if valeur('STOCKAGE_FICHIERS', 'disque').lower() == 'base':
        # Fichiers dans la base de données : ni MEDIA_ROOT ni nginx
        return
    media_root = valeur('MEDIA_ROOT')
    # Chemin absolu (le serveur est sous Linux ; os.path.isabs refuse « /srv/... » sous Windows)
    if not media_root or not (media_root.startswith('/') or os.path.isabs(media_root)):
        raise ImproperlyConfigured(
            "MEDIA_ROOT doit être défini en production : chemin absolu d'un dossier qu'aucun serveur web ne publie "
            "(pièces d'identité et photos, servies seulement par lien signé)."
        )
    prefixe = valeur('FICHIERS_X_ACCEL_PREFIX')
    if prefixe and not (prefixe.startswith('/') and prefixe.endswith('/')):
        raise ImproperlyConfigured("FICHIERS_X_ACCEL_PREFIX doit commencer et finir par / (ex. /fichiers-prives/).")


if not DEBUG and not TESTING:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = env_bool('SECURE_SSL_REDIRECT', True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = int(os.environ.get('SECURE_HSTS_SECONDS', '31536000'))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = env_bool('SECURE_HSTS_PRELOAD', False)
    SECURE_CONTENT_TYPE_NOSNIFF = True
    verifier_config_production(os.environ)


# LOG_FORMAT=json en production : une ligne JSON par événement, avec l'identifiant de requête
LOG_FORMAT = os.environ.get('LOG_FORMAT', 'texte').strip().lower()
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'filters': {'requete': {'()': 'base.journal.FiltreRequete'}},
    'formatters': {
        'texte': {'format': '%(asctime)s %(levelname)s %(name)s [%(request_id)s] %(message)s'},
        'json': {'()': 'base.journal.FormatJSON'},
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'filters': ['requete'],
            'formatter': 'json' if LOG_FORMAT == 'json' else 'texte',
        },
    },
    'loggers': {
        'klata': {'handlers': ['console'], 'level': os.environ.get('LOG_LEVEL', 'INFO')},
        'django.request': {'handlers': ['console'], 'level': 'ERROR', 'propagate': False},
    },
}

# Sentry (facultatif) : pip install sentry-sdk, puis SENTRY_DSN
SENTRY_DSN = os.environ.get('SENTRY_DSN', '')
if SENTRY_DSN and not TESTING:
    from base.journal import activer_sentry
    activer_sentry(SENTRY_DSN, os.environ.get('SENTRY_ENVIRONMENT', 'production' if not DEBUG else 'developpement'))


# ---------------------------------------------------------------- Back-office (django-unfold)
from django.urls import reverse_lazy  # noqa: E402
from django.templatetags.static import static  # noqa: E402


def _lien(nom):
    return reverse_lazy(f'admin:{nom}_changelist')


UNFOLD = {
    'SITE_TITLE': 'KLATA · Administration',
    'SITE_HEADER': 'KLATA',
    'SITE_SUBHEADER': 'Administration',
    # Logo KLATA (le même que le site) dans le menu et l'onglet du navigateur
    'SITE_ICON': lambda request: static('klata/logo-clair.svg'),  # logo sur fond blanc (menu blanc)
    'SITE_FAVICONS': [
        {'rel': 'icon', 'sizes': 'any', 'type': 'image/svg+xml', 'href': lambda request: static('klata/favicon.svg')},
    ],
    'SITE_URL': '/',
    'THEME': 'light',
    'BORDER_RADIUS': '12px',
    'SHOW_HISTORY': True,
    'SHOW_VIEW_ON_SITE': False,
    'DASHBOARD_CALLBACK': 'klata.tableau_de_bord.tableau_de_bord',
    # Habillage façon prototype : menu bleu nuit, Plus Jakarta Sans, cartes arrondies
    'STYLES': [lambda request: static('klata/admin.css')],
    'COLORS': {
        # Bleu marine KLATA
        'primary': {
            '50': '#F0F4FC', '100': '#DFE8F7', '200': '#C3D5F0', '300': '#99B9E7',
            '400': '#6994DA', '500': '#4673CC', '600': '#3459B0', '700': '#2B478F',
            '800': '#1D3A8A', '900': '#0A2463', '950': '#061538',
        },
    },
    'SIDEBAR': {
        'show_search': True,
        # Le menu KLATA contient déjà toutes les pages : pas de panneau « toutes les applications » en double
        'show_all_applications': False,
        'navigation': [
            {
                'title': 'Vue d’ensemble',
                'items': [
                    {'title': 'Tableau de bord', 'icon': 'dashboard', 'link': reverse_lazy('admin:index')},
                ],
            },
            {
                'title': 'Documents',
                'collapsible': True,
                'items': [
                    {'title': 'Vue d’ensemble', 'icon': 'folder_open', 'link': reverse_lazy('backoffice:documents')},
                    {'title': 'Déclarations de perte', 'icon': 'search', 'link': _lien('document_declarationperte')},
                    {'title': 'Documents trouvés', 'icon': 'task_alt', 'link': _lien('document_declarationdecouverte')},
                    {'title': 'Types et tarifs', 'icon': 'badge', 'link': _lien('document_typedocument')},
                ],
            },
            {
                'title': 'Dossiers et argent',
                'collapsible': True,
                'items': [
                    {'title': 'Vue d’ensemble', 'icon': 'account_balance_wallet', 'link': reverse_lazy('backoffice:argent')},
                    {'title': 'Dossiers', 'icon': 'link', 'link': _lien('transaction_transaction')},
                    {'title': 'Retraits', 'icon': 'payments', 'link': _lien('transaction_retrait'),
                     'badge': 'klata.tableau_de_bord.badge_retraits'},
                    {'title': 'Reversements police', 'icon': 'account_balance', 'link': _lien('transaction_reversementpolice'),
                     'badge': 'klata.tableau_de_bord.badge_reversements'},
                    {'title': 'Frais d’activation', 'icon': 'receipt_long', 'link': _lien('transaction_paiementdeclaration')},
                    {'title': 'Packs', 'icon': 'inventory_2', 'link': _lien('transaction_lot')},
                    {'title': 'Références de paiement', 'icon': 'tag', 'link': _lien('transaction_referencepaiement')},
                ],
            },
            {
                'title': 'Commissariats',
                'collapsible': True,
                'items': [
                    {'title': 'Vue d’ensemble', 'icon': 'space_dashboard', 'link': reverse_lazy('backoffice:commissariats')},
                    {'title': 'Commissariats', 'icon': 'local_police', 'link': _lien('commissariat_commissariat')},
                    {'title': 'Agents', 'icon': 'badge', 'link': _lien('commissariat_agent')},
                    {'title': 'Dépôts', 'icon': 'move_to_inbox', 'link': _lien('commissariat_depot')},
                    {'title': 'Alertes', 'icon': 'warning', 'link': _lien('commissariat_alerte'),
                     'badge': 'klata.tableau_de_bord.badge_alertes'},
                    {'title': 'Journal du guichet', 'icon': 'history', 'link': _lien('commissariat_journalguichet')},
                    {'title': 'Inventaires', 'icon': 'checklist', 'link': _lien('commissariat_inventaire')},
                ],
            },
            {
                'title': 'Comptes',
                'collapsible': True,
                'items': [
                    {'title': 'Vue d’ensemble', 'icon': 'space_dashboard', 'link': reverse_lazy('backoffice:comptes')},
                    {'title': 'Citoyens', 'icon': 'group', 'link': _lien('compte_compte'),
                     'badge': 'klata.tableau_de_bord.badge_identites'},
                    {'title': 'Consentements', 'icon': 'verified_user', 'link': _lien('compte_consentement')},
                    {'title': 'Codes SMS', 'icon': 'sms', 'link': _lien('compte_codeotp')},
                    {'title': 'Groupes', 'icon': 'admin_panel_settings', 'link': _lien('auth_group')},
                ],
            },
            {
                'title': 'Communication',
                'collapsible': True,
                'items': [
                    {'title': 'Vue d’ensemble', 'icon': 'space_dashboard', 'link': reverse_lazy('backoffice:communication')},
                    {'title': 'Notifications', 'icon': 'notifications', 'link': _lien('notification_notification')},
                    {'title': 'Envois SMS', 'icon': 'outgoing_mail', 'link': _lien('notification_envoisms')},
                    {'title': 'Témoignages', 'icon': 'reviews', 'link': _lien('temoignage_temoignage')},
                ],
            },
            {
                'title': 'Paramètres',
                'collapsible': True,
                'items': [
                    {'title': 'Vue d’ensemble', 'icon': 'tune', 'link': reverse_lazy('backoffice:parametres')},
                    {'title': 'Villes', 'icon': 'location_city', 'link': _lien('localisation_ville')},
                    {'title': 'Jours fériés', 'icon': 'event_busy', 'link': _lien('localisation_jourferie')},
                    {'title': 'Pays', 'icon': 'public', 'link': _lien('localisation_pays')},
                    {'title': 'Districts', 'icon': 'map', 'link': _lien('localisation_district')},
                    {'title': 'Régions', 'icon': 'map', 'link': _lien('localisation_region')},
                    {'title': 'Départements', 'icon': 'map', 'link': _lien('localisation_departement')},
                    {'title': 'Sous-préfectures', 'icon': 'map', 'link': _lien('localisation_sousprefecture')},
                ],
            },
        ],
    },
}
