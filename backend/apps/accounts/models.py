
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class UserManager(BaseUserManager):
    """Gestion des comptes utilisant l'adresse e-mail."""

    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("Une adresse e-mail est obligatoire.")

        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", "SUPER_ADMIN")

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Un super administrateur doit avoir is_staff=True.")

        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Un super administrateur doit avoir is_superuser=True.")

        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):

    class Role(models.TextChoices):
        SUPER_ADMIN = "SUPER_ADMIN", "Super administrateur"
        ADMIN = "ADMIN", "Administrateur"
        AGENT = "AGENT", "Agent de collecte"
        CONTROLEUR = "CONTROLEUR", "Contrôleur"
        RESPONSABLE_VALIDATION = "RESPONSABLE_VALIDATION", "Responsable de validation"
        RESPONSABLE_PRODUCTION = "RESPONSABLE_PRODUCTION", "Responsable de production"
        AGENT_DELIVRANCE = "AGENT_DELIVRANCE", "Agent de délivrance"

    class AccountStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Actif"
        INACTIVE = "INACTIVE", "Inactif"
        SUSPENDED = "SUSPENDED", "Suspendu"
        DISABLED = "DISABLED", "Désactivé"

    username = None

    email = models.EmailField(
        unique=True,
        verbose_name="Adresse e-mail"
    )

    role = models.CharField(
        max_length=30,
        choices=Role.choices,
        default=Role.AGENT,
        verbose_name="Rôle"
    )

    account_status = models.CharField(
        max_length=20,
        choices=AccountStatus.choices,
        default=AccountStatus.ACTIVE,
        verbose_name="Statut du compte",
    )

    telephone = models.CharField(
        max_length=20,
        blank=True,
        verbose_name="Téléphone"
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = UserManager()

    def __str__(self):
        return self.email
