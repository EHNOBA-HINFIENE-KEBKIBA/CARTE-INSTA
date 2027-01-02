from django.conf import settings
from django.db import models
from django.utils import timezone


class Personne(models.Model):
    class Statut(models.TextChoices):
        ACTIF = "ACTIF", "Actif"
        INACTIF = "INACTIF", "Inactif"
        SUSPENDU = "SUSPENDU", "Suspendu"
        A_VERIFIER = "A_VERIFIER", "À vérifier"
        ARCHIVE = "ARCHIVE", "Archivé"

    class Sexe(models.TextChoices):
        HOMME = "HOMME", "Homme"
        FEMME = "FEMME", "Femme"
        AUTRE = "AUTRE", "Autre"

    identifiant_interne = models.CharField(
        max_length=32,
        unique=True,
        editable=False,
    )
    nom = models.CharField(max_length=150)
    prenoms = models.CharField(max_length=200)
    sexe = models.CharField(
        max_length=10,
        choices=Sexe.choices,
        blank=True,
    )
    date_naissance = models.DateField(blank=True, null=True)
    lieu_naissance = models.CharField(max_length=150, blank=True)
    ville_residence = models.CharField(max_length=150, blank=True)
    nationalite = models.CharField(max_length=100, blank=True)
    telephone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    photographie = models.ImageField(upload_to="photos/personnes/", blank=True)
    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.A_VERIFIER,
    )
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("nom", "prenoms")

    def save(self, *args, **kwargs):
        if not self.identifiant_interne:
            year = timezone.now().year
            prefix = f"PER-{year}-"
            existing_numbers = []
            for identifiant in Personne.objects.filter(
                identifiant_interne__startswith=prefix
            ).values_list("identifiant_interne", flat=True):
                suffix = identifiant.rpartition("-")[2]
                if suffix.isdigit():
                    existing_numbers.append(int(suffix))
            next_number = max(existing_numbers, default=0) + 1
            self.identifiant_interne = f"{prefix}{next_number:05d}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.prenoms} {self.nom}"


class IdentifiantPersonne(models.Model):
    class Type(models.TextChoices):
        MATRICE_ETUDIANT = "MATRICULE_ETUDIANT", "Matricule étudiant"
        MATRICULE_PROFESSIONNEL = "MATRICULE_PROFESSIONNEL", "Matricule professionnel"
        IDENTIFIANT_EXTERNE = "IDENTIFIANT_EXTERNE", "Identifiant externe"

    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        related_name="identifiants",
    )
    type_identifiant = models.CharField(max_length=30, choices=Type.choices)
    valeur = models.CharField(max_length=100)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("type_identifiant", "valeur"),
                name="unicite_valeur_identifiant",
            ),
        ]

    def __str__(self):
        return f"{self.type_identifiant}: {self.valeur}"


class HistoriquePersonne(models.Model):
    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        related_name="historique",
    )
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="modifications_personnes",
    )
    action = models.CharField(max_length=100)
    anciennes_valeurs = models.JSONField(default=dict)
    nouvelles_valeurs = models.JSONField(default=dict)
    motif = models.CharField(max_length=500, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)


class PersonneCampagne(models.Model):
    class Nature(models.TextChoices):
        ORIGINE = "ORIGINE", "Campagne d'origine"
        REUTILISATION = "REUTILISATION", "Réutilisation dans la campagne"

    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        related_name="campagnes_associees",
    )
    campagne = models.ForeignKey(
        "campagnes.Campagne",
        on_delete=models.CASCADE,
        related_name="associations_personnes",
    )
    nature = models.CharField(max_length=20, choices=Nature.choices)
    associe_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="associations_personnes_campagnes",
        blank=True,
        null=True,
    )
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("personne", "campagne"),
                name="unicite_personne_campagne",
            ),
            models.UniqueConstraint(
                fields=("personne",),
                condition=models.Q(nature="ORIGINE"),
                name="unicite_campagne_origine_personne",
            ),
        ]
