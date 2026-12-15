from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from uuid import uuid4

from apps.campagnes.models import Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte


class Attribution(models.Model):
    class Statut(models.TextChoices):
        EN_PREPARATION = "EN_PREPARATION", "En préparation"
        EN_ATTENTE_VALIDATION = "EN_ATTENTE_VALIDATION", "En attente de validation"
        VALIDEE = "VALIDEE", "Validée"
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
        CHANGEMENT_INFORMATION = "CHANGEMENT_INFORMATION", "Changement d'information"
        AUTRE = "AUTRE", "Autre motif autorisé"

    reference = models.CharField(max_length=50, unique=True, editable=False)
    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        related_name="attributions",
    )
    type_carte = models.ForeignKey(
        TypeCarte,
        on_delete=models.PROTECT,
        related_name="attributions",
    )
    demande_origine = models.OneToOneField(
        DemandeCarte,
        on_delete=models.PROTECT,
        related_name="attribution",
    )
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="attributions",
    )
    date_attribution = models.DateField(default=timezone.localdate)
    date_debut_validite = models.DateField()
    date_fin_validite = models.DateField()
    statut = models.CharField(
        max_length=30,
        choices=Statut.choices,
        default=Statut.EN_PREPARATION,
    )
    numero_carte = models.CharField(max_length=100, blank=True)
    attribution_remplacee = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="remplacements",
    )
    motif_remplacement = models.CharField(
        max_length=30,
        choices=MotifRemplacement.choices,
        blank=True,
    )
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-cree_le",)

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = f"ATR-{timezone.now():%Y}-{uuid4().hex[:10].upper()}"
        super().save(*args, **kwargs)

    def clean(self):
        if self.date_fin_validite < self.date_debut_validite:
            raise ValidationError({
                "date_fin_validite": "La date de fin ne peut pas précéder la date de début.",
            })
        if self.motif_remplacement and not self.attribution_remplacee:
            raise ValidationError({
                "attribution_remplacee": "Une attribution remplacée doit être indiquée.",
            })

    def __str__(self):
        return f"{self.reference} - {self.personne}"


class HistoriqueAttribution(models.Model):
    attribution = models.ForeignKey(
        Attribution,
        on_delete=models.CASCADE,
        related_name="historique",
    )
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="historique_attributions",
    )
    ancien_statut = models.CharField(max_length=30, blank=True)
    nouveau_statut = models.CharField(max_length=30)
    motif = models.CharField(max_length=500, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)
