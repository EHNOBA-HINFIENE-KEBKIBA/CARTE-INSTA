
from django.conf import settings
from django.db import models
from django.utils import timezone
import uuid


class Attribution(models.Model):

    class Statut(models.TextChoices):
        EN_PREPARATION = "EN_PREPARATION", "En préparation"
        PRETE_PRODUCTION = "PRETE_PRODUCTION", "Prête pour production"
        EN_PRODUCTION = "EN_PRODUCTION", "En production"
        PRODUITE = "PRODUITE", "Produite"
        PRETE_DELIVRANCE = "PRETE_DELIVRANCE", "Prête à être délivrée"
        DELIVREE = "DELIVREE", "Délivrée"
        ACTIVE = "ACTIVE", "Active"
        EXPIREE = "EXPIREE", "Expirée"
        SUSPENDUE = "SUSPENDUE", "Suspendue"
        REMPLACEE = "REMPLACEE", "Remplacée"
        ANNULEE = "ANNULEE", "Annulée"

    class MotifRemplacement(models.TextChoices):
        PERTE = "PERTE", "Perte"
        VOL = "VOL", "Vol"
        DETERIORATION = "DETERIORATION", "Détérioration"
        ERREUR_IMPRESSION = "ERREUR_IMPRESSION", "Erreur d'impression"
        CHANGEMENT_INFORMATION = (
            "CHANGEMENT_INFORMATION",
            "Changement d'information",
        )
        AUTRE = "AUTRE", "Autre"

    reference = models.CharField(
        max_length=40,
        unique=True,
        editable=False,
    )

    personne = models.ForeignKey(
        "personnes.Personne",
        on_delete=models.PROTECT,
        related_name="attributions",
    )

    type_carte = models.ForeignKey(
        "types_cartes.TypeCarte",
        on_delete=models.PROTECT,
        related_name="attributions",
    )

    demande_origine = models.OneToOneField(
        "demandes.DemandeCarte",
        on_delete=models.PROTECT,
        related_name="attribution",
    )

    campagne = models.ForeignKey(
        "campagnes.Campagne",
        on_delete=models.PROTECT,
        related_name="attributions",
        null=True,
        blank=True,
    )

    date_attribution = models.DateField(
        default=timezone.localdate,
    )

    date_debut_validite = models.DateField(
        null=True,
        blank=True,
    )

    date_fin_validite = models.DateField(
        null=True,
        blank=True,
    )

    statut = models.CharField(
        max_length=30,
        choices=Statut.choices,
        default=Statut.EN_PREPARATION,
    )

    numero_carte = models.CharField(
        max_length=100,
        blank=True,
    )

    attribution_remplacee = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        related_name="remplacements",
        null=True,
        blank=True,
    )

    motif_remplacement = models.CharField(
        max_length=30,
        choices=MotifRemplacement.choices,
        blank=True,
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        ordering = ("-cree_le",)

    def __str__(self):
        return self.reference

    def save(self, *args, **kwargs):
        if not self.reference:
            annee = timezone.now().year
            self.reference = (
                f"ATR-{annee}-{uuid.uuid4().hex[:10].upper()}"
            )

        self.full_clean()
        super().save(*args, **kwargs)

    def clean(self):
        from django.core.exceptions import ValidationError

        erreurs = {}

        if (
            self.date_debut_validite
            and self.date_fin_validite
            and self.date_fin_validite < self.date_debut_validite
        ):
            erreurs["date_fin_validite"] = (
                "La date de fin ne peut pas précéder la date de début."
            )

        if self.motif_remplacement and not self.attribution_remplacee:
            erreurs["attribution_remplacee"] = (
                "Une attribution remplacée doit être indiquée."
            )

        if self.attribution_remplacee_id and self.pk:
            if self.attribution_remplacee_id == self.pk:
                erreurs["attribution_remplacee"] = (
                    "Une attribution ne peut pas se remplacer elle-même."
                )

        if erreurs:
            raise ValidationError(erreurs)


class HistoriqueAttribution(models.Model):

    attribution = models.ForeignKey(
        Attribution,
        on_delete=models.PROTECT,
        related_name="historique",
    )

    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="historiques_attributions",
    )

    ancien_statut = models.CharField(
        max_length=30,
        choices=Attribution.Statut.choices,
    )

    nouveau_statut = models.CharField(
        max_length=30,
        choices=Attribution.Statut.choices,
    )

    motif = models.CharField(
        max_length=500,
        blank=True,
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        ordering = ("-cree_le",)

    def __str__(self):
        return (
            f"{self.attribution.reference} : "
            f"{self.ancien_statut} → {self.nouveau_statut}"
        )
