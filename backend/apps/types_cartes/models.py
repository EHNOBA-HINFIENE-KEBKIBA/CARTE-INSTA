from django.db import models
from django.core.exceptions import ValidationError


class TypeCarte(models.Model):
    nom = models.CharField(max_length=150)
    code = models.CharField(max_length=50, unique=True)
    description = models.TextField(blank=True)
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
    class TypeChamp(models.TextChoices):
        TEXTE = "TEXTE", "Texte"
        NOMBRE = "NOMBRE", "Nombre"
        DATE = "DATE", "Date"
        LISTE = "LISTE", "Liste de choix"
        BOOLEEN = "BOOLEEN", "Oui ou Non"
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
    obligatoire = models.BooleanField(default=False)
    valeur_defaut = models.CharField(max_length=500, blank=True)
    longueur_maximale = models.PositiveIntegerField(
        blank=True,
        null=True,
    )
    ordre_affichage = models.PositiveIntegerField(default=0)
    visible_export = models.BooleanField(default=True)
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
        if self.type_champ == self.TypeChamp.LISTE and not self.options:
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