from django.conf import settings
from django.db import models


class ImportationPersonnes(models.Model):
    class Statut(models.TextChoices):
        PRETE = "PRETE", "Prête à confirmer"
        TERMINEE = "TERMINEE", "Importée"

    fichier_source = models.CharField(max_length=255)
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="importations_personnes",
    )
    lignes = models.JSONField(default=list)
    erreurs = models.JSONField(default=list)
    avertissements = models.JSONField(default=list)
    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.PRETE,
    )
    cree_le = models.DateTimeField(auto_now_add=True)
    importe_le = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ("-cree_le",)
