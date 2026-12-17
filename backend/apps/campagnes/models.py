from django.conf import settings
from django.db import models
from datetime import date, datetime
from uuid import uuid4
from apps.types_cartes.models import TypeCarte
from apps.structures.models import Structure


class Campagne(models.Model):
    class Statut(models.TextChoices):
        BROUILLON = "BROUILLON", "Brouillon"
        PLANIFIEE = "PLANIFIEE", "Planifiée"
        ACTIVE = "ACTIVE", "Active"
        SUSPENDUE = "SUSPENDUE", "Suspendue"
        CLOTUREE = "CLOTUREE", "Clôturée"
        ARCHIVE = "ARCHIVE", "Archivée"
        ANNULEE = "ANNULEE", "Annulée"

    reference = models.CharField(
        max_length=50,
        unique=True,
        editable=False,
    )
    nom = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    instructions = models.TextField(blank=True)
    type_carte = models.ForeignKey(
        TypeCarte,
        on_delete=models.PROTECT,
        related_name="campagnes",
    )
    date_debut = models.DateField()
    date_fin = models.DateField()
    annee_academique = models.CharField(max_length=20, blank=True)
    collecte_publique_active = models.BooleanField(default=False)
    jeton_public = models.UUIDField(default=uuid4, unique=True, editable=False)
    formulaire_version = models.PositiveIntegerField(default=1)
    formulaire_snapshot = models.JSONField(default=dict, blank=True)
    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.BROUILLON,
    )
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-cree_le",)

    def save(self, *args, **kwargs):
        if not self.jeton_public:
            self.jeton_public = uuid4()
        if not self.reference:
            if isinstance(self.date_debut, datetime):
                annee = self.date_debut.year
            elif isinstance(self.date_debut, date):
                annee = self.date_debut.year
            else:
                annee = date.fromisoformat(str(self.date_debut)).year

            suffixe = uuid4().hex[:8].upper()
            self.reference = f"CAMP-{annee}-{suffixe}"
        super().save(*args, **kwargs)

    def clean(self):
        from django.core.exceptions import ValidationError

        if self.date_fin < self.date_debut:
            raise ValidationError({
                "date_fin": "La date de fin ne peut pas précéder la date de début.",
            })

    def __str__(self):
        return f"{self.nom} ({self.reference})"


class AffectationCampagne(models.Model):
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.CASCADE,
        related_name="affectations",
    )
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="affectations_campagnes",
    )
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("campagne", "agent"),
                name="unicite_affectation_campagne",
            ),
        ]


class ElementCampagneAutorise(models.Model):
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.CASCADE,
        related_name="elements_structure_autorises",
    )
    structure = models.ForeignKey(
        Structure,
        on_delete=models.PROTECT,
        related_name="autorisations_campagnes",
    )
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("campagne", "structure"),
                name="unicite_structure_campagne",
            ),
        ]