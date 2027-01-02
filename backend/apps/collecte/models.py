import uuid

from django.conf import settings
from django.db import models

from apps.campagnes.models import Campagne


class OperationSynchronisation(models.Model):
    class TypeOperation(models.TextChoices):
        PERSONNE = "PERSONNE", "Personne"
        DEMANDE = "DEMANDE", "Demande de carte"

    class Statut(models.TextChoices):
        RECUE = "RECUE", "Reçue"
        TRAITEE = "TRAITEE", "Traitée"
        CONFLIT = "CONFLIT", "Conflit à résoudre"
        ECHEC = "ECHEC", "Échec"

    identifiant_operation = models.UUIDField(default=uuid.uuid4, unique=True)
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="operations_synchronisation",
    )
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.PROTECT,
        related_name="operations_synchronisation",
    )
    type_operation = models.CharField(max_length=20, choices=TypeOperation.choices)
    donnees = models.JSONField()
    empreinte_photographie = models.CharField(max_length=64, blank=True)
    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.RECUE,
    )
    resultat_serveur = models.JSONField(default=dict, blank=True)
    erreur = models.TextField(blank=True)
    recue_le = models.DateTimeField(auto_now_add=True)
    traitee_le = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ("recue_le",)

