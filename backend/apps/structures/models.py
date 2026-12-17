from django.db import models

from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte


class ModeleStructure(models.Model):
    class Categorie(models.TextChoices):
        ETUDIANTE = "ETUDIANTE", "Carte étudiante"
        CHAMBRE_DELEGUES = "CHAMBRE_DELEGUES", "Chambre des délégués"
        ADMINISTRATIVE = "ADMINISTRATIVE", "Structure administrative"
        CLUB_ASSOCIATION = "CLUB_ASSOCIATION", "Club ou association"
        SIMPLE = "SIMPLE", "Structure simple"

    nom = models.CharField(max_length=150)
    code = models.CharField(max_length=50, unique=True)
    categorie = models.CharField(max_length=30, choices=Categorie.choices)
    description = models.TextField(blank=True)
    niveaux = models.JSONField(default=list)
    actif = models.BooleanField(default=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("nom",)

    def __str__(self):
        return self.nom


class ConfigurationStructureType(models.Model):
    type_carte = models.OneToOneField(
        TypeCarte,
        on_delete=models.PROTECT,
        related_name="configuration_structure",
    )
    modele_origine = models.ForeignKey(
        ModeleStructure,
        on_delete=models.PROTECT,
        related_name="configurations",
    )
    niveaux_personnalises = models.JSONField(default=list)
    actif = models.BooleanField(default=True)
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)


class Structure(models.Model):
    class Type(models.TextChoices):
        ETABLISSEMENT = "ETABLISSEMENT", "Établissement"
        FACULTE = "FACULTE", "Faculté"
        DEPARTEMENT = "DEPARTEMENT", "Département"
        FILIERE = "FILIERE", "Filière"
        NIVEAU = "NIVEAU", "Niveau d'étude"
        SERVICE = "SERVICE", "Service"
        DIRECTION = "DIRECTION", "Direction"
        ORGANISATION = "ORGANISATION", "Organisation"
        CLUB = "CLUB", "Club"
        ASSOCIATION = "ASSOCIATION", "Association"
        COMMISSION = "COMMISSION", "Commission"

    nom = models.CharField(max_length=150)
    code = models.CharField(max_length=50, unique=True)
    type_structure = models.CharField(max_length=30, choices=Type.choices)
    structure_parente = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="structures_enfants",
    )
    type_carte = models.ForeignKey(
        TypeCarte,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="structures_personnalisees",
    )
    modele_origine = models.ForeignKey(
        ModeleStructure,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="structures_clones",
    )
    active = models.BooleanField(default=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("nom",)

    def __str__(self):
        return f"{self.nom} ({self.code})"


class Appartenance(models.Model):
    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        related_name="appartenances",
    )
    structure = models.ForeignKey(
        Structure,
        on_delete=models.PROTECT,
        related_name="appartenances",
    )
    fonction = models.CharField(max_length=150, blank=True)
    date_debut = models.DateField()
    date_fin = models.DateField(blank=True, null=True)
    active = models.BooleanField(default=True)
    document_justificatif = models.CharField(max_length=500, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-date_debut",)

    def clean(self):
        super().clean()
        if self.date_fin and self.date_fin < self.date_debut:
            from django.core.exceptions import ValidationError
            raise ValidationError({
                "date_fin": "La date de fin ne peut pas précéder la date de début.",
            })

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class Mandat(models.Model):
    class Statut(models.TextChoices):
        PREVU = "PREVU", "Prévu"
        ACTIF = "ACTIF", "Actif"
        TERMINE = "TERMINE", "Terminé"
        INTERROMPU = "INTERROMPU", "Interrompu"
        ANNULE = "ANNULE", "Annulé"

    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        related_name="mandats",
    )
    organisation = models.ForeignKey(
        Structure,
        on_delete=models.PROTECT,
        related_name="mandats",
    )
    fonction = models.CharField(max_length=150)
    promotion = models.CharField(max_length=100, blank=True)
    date_debut = models.DateField()
    date_fin_prevue = models.DateField(blank=True, null=True)
    date_fin_effective = models.DateField(blank=True, null=True)
    reference_nomination = models.CharField(max_length=200, blank=True)
    document_justificatif = models.CharField(max_length=500, blank=True)
    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.PREVU,
    )
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-date_debut",)

    def clean(self):
        super().clean()
        from django.core.exceptions import ValidationError

        if self.date_fin_prevue and self.date_fin_prevue < self.date_debut:
            raise ValidationError({
                "date_fin_prevue": "La date de fin ne peut pas précéder la date de début.",
            })
        if self.date_fin_effective and self.date_fin_effective < self.date_debut:
            raise ValidationError({
                "date_fin_effective": "La date effective ne peut pas précéder la date de début.",
            })

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)
