from django.conf import settings
from django.db import models
from django.utils import timezone
from uuid import uuid4

from apps.attributions.models import Attribution
from apps.campagnes.models import Campagne
from apps.types_cartes.models import TypeCarte


class LotProduction(models.Model):
    class Statut(models.TextChoices):
        PREPARE = "PREPARE", "Préparé"
        EXPORTE = "EXPORTE", "Exporté"
        EN_COURS = "EN_COURS", "En cours de production"
        PARTIELLEMENT_PRODUIT = "PARTIELLEMENT_PRODUIT", "Partiellement produit"
        PRODUIT = "PRODUIT", "Produit"
        SUSPENDU = "SUSPENDU", "Suspendu"
        ANNULE = "ANNULE", "Annulé"

    reference = models.CharField(max_length=50, unique=True, editable=False)
    type_carte = models.ForeignKey(
        TypeCarte,
        on_delete=models.PROTECT,
        related_name="lots_production",
    )
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="lots_production",
    )
    responsable = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="lots_production",
    )
    nombre_cartes = models.PositiveIntegerField(default=0)
    statut = models.CharField(
        max_length=30,
        choices=Statut.choices,
        default=Statut.PREPARE,
    )
    observations = models.TextField(blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-cree_le",)

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = f"LOT-{timezone.now():%Y}-{uuid4().hex[:10].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.reference} ({self.nombre_cartes})"


class ElementProduction(models.Model):
    class Statut(models.TextChoices):
        A_PRODUIRE = "A_PRODUIRE", "À produire"
        EN_PRODUCTION = "EN_PRODUCTION", "En production"
        PRODUIT = "PRODUIT", "Produit"
        DEFECTUEUX = "DEFECTUEUX", "Défectueux"
        A_REIMPRIMER = "A_REIMPRIMER", "À réimprimer"
        ANNULE = "ANNULE", "Annulé"

    lot = models.ForeignKey(
        LotProduction,
        on_delete=models.CASCADE,
        related_name="elements",
    )
    attribution = models.ForeignKey(
        Attribution,
        on_delete=models.PROTECT,
        related_name="elements_production",
    )
    numero_carte = models.CharField(max_length=100, blank=True)
    statut = models.CharField(
        max_length=30,
        choices=Statut.choices,
        default=Statut.A_PRODUIRE,
    )
    motif_defectuosite = models.CharField(max_length=500, blank=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("lot", "attribution"),
                name="unicite_element_lot_attribution",
            ),
        ]


class Reimpression(models.Model):
    attribution = models.ForeignKey(
        Attribution,
        on_delete=models.PROTECT,
        related_name="reimpressions",
    )
    element_production = models.ForeignKey(
        ElementProduction,
        on_delete=models.PROTECT,
        related_name="reimpressions",
    )
    motif = models.CharField(max_length=500)
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="reimpressions",
    )
    cree_le = models.DateTimeField(auto_now_add=True)
