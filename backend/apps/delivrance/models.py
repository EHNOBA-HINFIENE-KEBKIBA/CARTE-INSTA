from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.attributions.models import Attribution


class Delivrance(models.Model):
    class Statut(models.TextChoices):
        DELIVREE = "DELIVREE", "Délivrée"
        REFUSEE = "REFUSEE", "Refusée"
        INDISPONIBLE = "INDISPONIBLE", "Bénéficiaire indisponible"

    attribution = models.ForeignKey(
        Attribution,
        on_delete=models.PROTECT,
        related_name="delivrance",
    )
    beneficiaire_identifie = models.BooleanField(default=False)
    date_remise = models.DateField(default=timezone.localdate)
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="delivrances",
    )
    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.DELIVREE,
    )
    observation = models.TextField(blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("attribution",),
                condition=models.Q(statut="DELIVREE"),
                name="unicite_delivrance_effective",
            ),
        ]
