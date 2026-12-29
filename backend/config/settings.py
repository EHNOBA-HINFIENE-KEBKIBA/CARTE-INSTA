
"""
Django settings for config project.
CARTE-INSTA
Django 6.0.11
Compatible PostgreSQL local et Neon.
"""

from pathlib import Path
import os
from datetime import timedelta
from urllib.parse import urlparse, parse_qsl
from urllib.parse import urlparse, parse_qsl, unquote

from dotenv import load_dotenv


# ============================================================
# 1. CONFIGURATION GENERALE
# ============================================================

BASE_DIR = Path(__file__).resolve().parent.parent

# Fichier .env utilisé par défaut.
# Possibilité de sélectionner .env.neon avec :
# CARTE_INSTA_ENV_FILE=.env.neon
ENV_FILE = os.getenv("CARTE_INSTA_ENV_FILE", ".env")

load_dotenv(BASE_DIR / ENV_FILE)


# ============================================================
# 2. SECURITE
# ============================================================

SECRET_KEY = os.getenv("SECRET_KEY")

if not SECRET_KEY:
    raise ValueError("SECRET_KEY doit être définie dans le fichier .env.")

DEBUG = os.getenv("DEBUG", "False").lower() == "true"

ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv(
        "ALLOWED_HOSTS",
        "127.0.0.1,localhost"
    ).split(",")
    if host.strip()
]


# ============================================================
# 3. APPLICATIONS
# ============================================================

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    "corsheaders",

    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",

    "drf_spectacular",
    "drf_spectacular_sidecar",
    "storages",

    "apps.accounts.apps.AccountsConfig",
    "apps.personnes.apps.PersonnesConfig",
    "apps.structures.apps.StructuresConfig",
    "apps.types_cartes.apps.TypesCartesConfig",
    "apps.campagnes.apps.CampagnesConfig",
    "apps.demandes.apps.DemandesConfig",
    "apps.attributions.apps.AttributionsConfig",
    "apps.production.apps.ProductionConfig",
    "apps.delivrance.apps.DelivranceConfig",
    "apps.collecte.apps.CollecteConfig",
    "apps.validation.apps.ValidationConfig",
    "apps.fichiers.apps.FichiersConfig",
    "apps.audit.apps.AuditConfig",
    "apps.exports.apps.ExportsConfig",
    "apps.rapports.apps.RapportsConfig",
    "apps.notifications.apps.NotificationsConfig",
    "apps.parametres.apps.ParametresConfig",
    "apps.importations.apps.ImportationsConfig",
]


# ============================================================
# 4. MIDDLEWARE
# ============================================================

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",

    "corsheaders.middleware.CorsMiddleware",

    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",

    "apps.audit.middleware.JournalApiMiddleware",

    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]


ROOT_URLCONF = "config.urls"

WSGI_APPLICATION = "config.wsgi.application"


# ============================================================
# 5. TEMPLATES
# ============================================================

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]


# ============================================================
# 6. BASE DE DONNEES
# PostgreSQL local ou Neon
# ============================================================

DATABASE_URL = os.getenv("DATABASE_URL")

if DATABASE_URL:

    # Connexion distante via DATABASE_URL
    parsed_database_url = urlparse(DATABASE_URL)

    if (
        parsed_database_url.scheme not in ("postgres", "postgresql")
        or not parsed_database_url.hostname
        or not parsed_database_url.path.strip("/")
        or not parsed_database_url.username
        or parsed_database_url.password is None
    ):
        raise ValueError("DATABASE_URL est invalide ou incomplète.")


    database_options = dict(parse_qsl(parsed_database_url.query))

    # SSL obligatoire pour Neon par défaut.
    database_options["sslmode"] = os.getenv(
        "DB_SSLMODE",
        "require"
    )

    # Adresse IPv4 facultative pour les réseaux sans IPv6 fonctionnel.
    # Le nom d'hôte original reste utilisé pour la vérification SSL.
    db_hostaddr = os.getenv("DB_HOSTADDR")

    if db_hostaddr:
        database_options["hostaddr"] = db_hostaddr


    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": parsed_database_url.path.lstrip("/"),           
            "USER": unquote(parsed_database_url.username),
            "PASSWORD": unquote(parsed_database_url.password),
            "HOST": parsed_database_url.hostname,
            "PORT": parsed_database_url.port or 5432,
            "OPTIONS": database_options,
            "CONN_MAX_AGE": 0,
        }
    }

else:

    # Connexion PostgreSQL locale
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("DB_NAME"),
            "USER": os.getenv("DB_USER"),
            "PASSWORD": os.getenv("DB_PASSWORD"),
            "HOST": os.getenv("DB_HOST", "127.0.0.1"),
            "PORT": os.getenv("DB_PORT", "5432"),
            "OPTIONS": {
                "sslmode": os.getenv("DB_SSLMODE", "prefer"),
            },
        }
    }


# ============================================================
# 7. VALIDATION DES MOTS DE PASSE
# ============================================================

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "UserAttributeSimilarityValidator"
        ),
    },
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "MinimumLengthValidator"
        ),
    },
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "CommonPasswordValidator"
        ),
    },
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "NumericPasswordValidator"
        ),
    },
]


# ============================================================
# 8. INTERNATIONALISATION
# ============================================================

LANGUAGE_CODE = "fr-fr"

TIME_ZONE = "Africa/Ndjamena"

USE_I18N = True

USE_TZ = True


# ============================================================
# 9. FICHIERS STATIQUES ET STOCKAGE DES MEDIAS
# ============================================================

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# Configuration du stockage des fichiers
R2_ENABLED = os.getenv("R2_ENABLED", "False").lower() == "true"

if R2_ENABLED:
    R2_ACCESS_KEY_ID = os.getenv("R2_ACCESS_KEY_ID")
    R2_SECRET_ACCESS_KEY = os.getenv("R2_SECRET_ACCESS_KEY")
    R2_BUCKET_NAME = os.getenv("R2_BUCKET_NAME")
    R2_ENDPOINT_URL = os.getenv("R2_ENDPOINT_URL")

    r2_missing = [
        name
        for name, value in {
            "R2_ACCESS_KEY_ID": R2_ACCESS_KEY_ID,
            "R2_SECRET_ACCESS_KEY": R2_SECRET_ACCESS_KEY,
            "R2_BUCKET_NAME": R2_BUCKET_NAME,
            "R2_ENDPOINT_URL": R2_ENDPOINT_URL,
        }.items()
        if not value
    ]

    if r2_missing:
        raise ValueError(
            "Configuration R2 incomplète : "
            + ", ".join(r2_missing)
        )

    STORAGES = {
        "default": {
            "BACKEND": "storages.backends.s3.S3Storage",
            "OPTIONS": {
                "access_key": R2_ACCESS_KEY_ID,
                "secret_key": R2_SECRET_ACCESS_KEY,
                "bucket_name": R2_BUCKET_NAME,
                "endpoint_url": R2_ENDPOINT_URL,
                "region_name": "auto",
                "signature_version": "s3v4",
                "addressing_style": "path",
                "default_acl": None,
                "querystring_auth": True,
                "querystring_expire": 3600,
                "file_overwrite": False,
                "location": "",
            },
        },
        "staticfiles": {
            "BACKEND": (
                "whitenoise.storage.CompressedManifestStaticFilesStorage"
            ),
        },
    }
else:
    STORAGES = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
        },
        "staticfiles": {
            "BACKEND": (
                "whitenoise.storage.CompressedManifestStaticFilesStorage"
            ),
        },
    }


# ============================================================
# 10. UTILISATEUR PERSONNALISE
# ============================================================

AUTH_USER_MODEL = "accounts.User"


# ============================================================
# 11. CORS ET CSRF
# ============================================================

CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CSRF_TRUSTED_ORIGINS",
        ""
    ).split(",")
    if origin.strip()
]

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        ""
    ).split(",")
    if origin.strip()
]


# ============================================================
# 12. DJANGO REST FRAMEWORK
# ============================================================

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),

    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),

    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",

    "DEFAULT_PAGINATION_CLASS": (
        "config.pagination.DynamicPageNumberPagination"
    ),

    "PAGE_SIZE": 25,

    "URL_FORMAT_OVERRIDE": None,

    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ),

    "DEFAULT_THROTTLE_RATES": {
        "anon": "30/minute",
        "user": "300/minute",
    },
}


# ============================================================
# 13. JWT
# ============================================================

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),

    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),

    "ROTATE_REFRESH_TOKENS": True,

    "BLACKLIST_AFTER_ROTATION": True,

    "UPDATE_LAST_LOGIN": True,
}


# ============================================================
# 14. DOCUMENTATION API
# ============================================================

SPECTACULAR_SETTINGS = {
    "TITLE": "APP DE CARTE INSTA API",

    "DESCRIPTION": (
        "API centrale de gestion des cartes "
        "d'identification de l'INSTA"
    ),

    "VERSION": "1.0.0",

    "SERVE_INCLUDE_SCHEMA": False,

    # Ressources Swagger hébergées localement
    "SWAGGER_UI_DIST": "SIDECAR",
    "SWAGGER_UI_FAVICON_HREF": "SIDECAR",
}


# ============================================================
# 15. IDENTIFIANT PAR DEFAUT
# ============================================================

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
