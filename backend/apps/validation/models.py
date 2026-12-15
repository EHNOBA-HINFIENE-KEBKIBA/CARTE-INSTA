from django.conf import settings
from django.db import models

from apps.demandes.models import DemandeCarte


class EnregistrementValidation(models.Model):
    class Decision(models.TextChoices):
        ACCEPTEE = "ACCEPTEE", "Contrôle accepté"
        A_CORRIGER = "A_CORRIGER", "À corriger"
        REFUSEE = "REFUSEE", "Contrôle refusé"

    demande = models.ForeignKey(
        DemandeCarte,
        on_delete=models.PROTECT,
        related_name="validations",
    )
    controleur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="controles_demandes",
    )
    decision = models.CharField(max_length=20, choices=Decision.choices)
    commentaire = models.TextField(blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-cree_le",)


class CorrectionDemande(models.Model):
    demande = models.ForeignKey(
        DemandeCarte,
        on_delete=models.PROTECT,
        related_name="corrections",
    )
    auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="corrections_demandes",
    )
    champ_concerne = models.CharField(max_length=100, blank=True)
    description = models.TextField()
    resolue = models.BooleanField(default=False)
    cree_le = models.DateTimeField(auto_now_add=True)
    resolue_le = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ("-cree_le",)


class ValidationFinale(models.Model):
    class Decision(models.TextChoices):
        VALIDEE = "VALIDEE", "Validée"
        A_CORRIGER = "A_CORRIGER", "À corriger"
        REFUSEE = "REFUSEE", "Refusée"

    demande = models.ForeignKey(
        DemandeCarte,
        on_delete=models.PROTECT,
        related_name="decisions_finales",
    )
    responsable = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="validations_finales",
    )
    decision = models.CharField(max_length=20, choices=Decision.choices)
    commentaire = models.TextField(blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-cree_le",)
