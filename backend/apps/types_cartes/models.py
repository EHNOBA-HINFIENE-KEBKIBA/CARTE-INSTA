from django.db import models
from django.core.exceptions import ValidationError


class TypeCarte(models.Model):
    class Categorie(models.TextChoices):
        ETUDIANTE = "ETUDIANTE", "Carte étudiante"
        CHAMBRE_DELEGUES = "CHAMBRE_DELEGUES", "Chambre des délégués"
        RESPONSABLE_ETUDIANT = "RESPONSABLE_ETUDIANT", "Responsable étudiant"
        CLUB = "CLUB", "Carte de club"
        ASSOCIATION = "ASSOCIATION", "Carte d'association"
        COMMISSION = "COMMISSION", "Carte de commission"
        PERSONNEL = "PERSONNEL", "Carte du personnel"
        TEMPORAIRE = "TEMPORAIRE", "Carte temporaire"
        PERSONNALISEE = "PERSONNALISEE", "Type personnalisé"

    nom = models.CharField(max_length=150)
    code = models.CharField(max_length=50, unique=True)
    description = models.TextField(blank=True)
    categorie = models.CharField(
        max_length=30,
        choices=Categorie.choices,
        default=Categorie.PERSONNALISEE,
    )
    configuration_version = models.PositiveIntegerField(default=1)
    photographie_obligatoire = models.BooleanField(default=False)
    documents_obligatoires = models.BooleanField(default=False)
    duree_validite_jours = models.PositiveIntegerField(
        blank=True,
        null=True,
    )
    actif = models.BooleanField(default=True)
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("nom",)

    def __str__(self):
        return f"{self.nom} ({self.code})"


class ChampCarte(models.Model):
    class TypeStructure(models.TextChoices):
        ETABLISSEMENT = "ETABLISSEMENT", "Établissement"
        FACULTE = "FACULTE", "Faculté"
        DEPARTEMENT = "DEPARTEMENT", "Département"
        FILIERE = "FILIERE", "Filière"
        NIVEAU = "NIVEAU", "Niveau"
        SERVICE = "SERVICE", "Service"
        DIRECTION = "DIRECTION", "Direction"
        ORGANISATION = "ORGANISATION", "Organisation"
        CLUB = "CLUB", "Club"
        ASSOCIATION = "ASSOCIATION", "Association"
        COMMISSION = "COMMISSION", "Commission"

    class TypeChamp(models.TextChoices):
        TEXTE = "TEXTE", "Texte"
        TEXTE_LONG = "TEXTE_LONG", "Texte long"
        NOMBRE = "NOMBRE", "Nombre"
        NOMBRE_DECIMAL = "NOMBRE_DECIMAL", "Nombre décimal"
        DATE = "DATE", "Date"
        LISTE = "LISTE", "Liste de choix"
        CHOIX_UNIQUE = "CHOIX_UNIQUE", "Choix unique"
        CHOIX_MULTIPLE = "CHOIX_MULTIPLE", "Choix multiple"
        BOOLEEN = "BOOLEEN", "Oui ou Non"
        TELEPHONE = "TELEPHONE", "Téléphone"
        EMAIL = "EMAIL", "Adresse e-mail"
        MATRICULE = "MATRICULE", "Matricule"
        PHOTO = "PHOTO", "Photo"
        FICHIER = "FICHIER", "Fichier"
        STRUCTURE = "STRUCTURE", "Référence à une structure"

    type_carte = models.ForeignKey(
        TypeCarte,
        on_delete=models.CASCADE,
        related_name="champs",
    )
    libelle = models.CharField(max_length=150)
    code = models.CharField(max_length=100)
    type_champ = models.CharField(
        max_length=20,
        choices=TypeChamp.choices,
    )
    type_structure = models.CharField(
        max_length=30,
        choices=TypeStructure.choices,
        blank=True,
    )
    obligatoire = models.BooleanField(default=False)
    aide = models.CharField(max_length=300, blank=True)
    valeur_defaut = models.CharField(max_length=500, blank=True)
    longueur_minimale = models.PositiveIntegerField(blank=True, null=True)
    longueur_maximale = models.PositiveIntegerField(
        blank=True,
        null=True,
    )
    ordre_affichage = models.PositiveIntegerField(default=0)
    visible_export = models.BooleanField(default=True)
    afficher_sur_carte = models.BooleanField(default=False)
    options = models.JSONField(default=list, blank=True)
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ("ordre_affichage", "libelle")
        constraints = [
            models.UniqueConstraint(
                fields=("type_carte", "code"),
                name="unicite_code_champ_carte",
            ),
        ]

    def clean(self):
        if self.type_champ in (
            self.TypeChamp.LISTE,
            self.TypeChamp.CHOIX_UNIQUE,
            self.TypeChamp.CHOIX_MULTIPLE,
        ) and not self.options:
            raise ValidationError({
                "options": "Une liste de choix doit contenir au moins une option.",
            })

        if self.code != self.code.strip():
            raise ValidationError({
                "code": "Le code ne doit pas contenir d'espaces.",
            })

        if not self.code.isidentifier():
            raise ValidationError({
                "code": "Le code doit être un identifiant valide.",
            })

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.libelle} ({self.code})"