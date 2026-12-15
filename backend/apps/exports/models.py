from django.conf import settings
from django.db import models
from django.utils import timezone
from uuid import uuid4

from apps.campagnes.models import Campagne
from apps.types_cartes.models import TypeCarte


class EnregistrementExport(models.Model):
    class Format(models.TextChoices):
        CSV = "CSV", "CSV"
        XLSX = "XLSX", "Excel"
        PDF = "PDF", "PDF"
        ZIP = "ZIP", "ZIP"

    reference = models.CharField(max_length=50, unique=True, editable=False)
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="exports",
    )
    type_carte = models.ForeignKey(
        TypeCarte,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="exports",
    )
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="exports_effectues",
    )
    format_fichier = models.CharField(max_length=10, choices=Format.choices)
    nombre_lignes = models.PositiveIntegerField()
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-cree_le",)

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = f"EXP-{timezone.now():%Y}-{uuid4().hex[:10].upper()}"
        super().save(*args, **kwargs)
