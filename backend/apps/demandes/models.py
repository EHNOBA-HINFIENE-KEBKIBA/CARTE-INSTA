from django.conf import settings
from django.db import models
from django.utils import timezone
from uuid import uuid4
from hashlib import sha256

from apps.campagnes.models import Campagne
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte


class DemandeCarte(models.Model):
    class Origine(models.TextChoices):
        CAMPAGNE = "CAMPAGNE", "Campagne"
        AGENT = "AGENT", "Agent de collecte"
        ADMINISTRATEUR = "ADMINISTRATEUR", "Administrateur"
        RENOUVELLEMENT = "RENOUVELLEMENT", "Renouvellement"
        PERTE = "PERTE", "Perte"
        DETERIORATION = "DETERIORATION", "Détérioration"

    class Motif(models.TextChoices):
        PREMIERE_DELIVRANCE = "PREMIERE_DELIVRANCE", "Première délivrance"
        RENOUVELLEMENT = "RENOUVELLEMENT", "Renouvellement"
        REMPLACEMENT = "REMPLACEMENT", "Remplacement"
        PERTE = "PERTE", "Perte"
        VOL = "VOL", "Vol"
        DETERIORATION = "DETERIORATION", "Détérioration"
        CORRECTION = "CORRECTION", "Correction administrative"
        AUTRE = "AUTRE", "Autre motif autorisé"

    class Statut(models.TextChoices):
        BROUILLON = "BROUILLON", "Brouillon"
        SOUMISE = "SOUMISE", "Soumise"
        EN_ATTENTE_CONTROLE = "EN_ATTENTE_CONTROLE", "En attente de contrôle"
        A_CORRIGER = "A_CORRIGER", "À corriger"
        CONTROLEE = "CONTROLEE", "Contrôlée"
        EN_ATTENTE_VALIDATION = "EN_ATTENTE_VALIDATION", "En attente de validation"
        VALIDEE = "VALIDEE", "Validée"
        REFUSEE = "REFUSEE", "Refusée"
        ANNULEE = "ANNULEE", "Annulée"
        CONVERTIE = "CONVERTIE", "Convertie en attribution"

    class SourceCollecte(models.TextChoices):
        AGENT = "AGENT", "Agent"
        MOBILE = "MOBILE", "Application mobile"
        WEB_PUBLIC = "WEB_PUBLIC", "Formulaire public"
        ADMINISTRATION = "ADMINISTRATION", "Administration"

    reference = models.CharField(max_length=50, unique=True, editable=False)
    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        related_name="demandes_cartes",
    )
    type_carte = models.ForeignKey(
        TypeCarte,
        on_delete=models.PROTECT,
        related_name="demandes",
    )
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="demandes",
    )
    origine = models.CharField(max_length=30, choices=Origine.choices)
    motif = models.CharField(max_length=30, choices=Motif.choices)
    agent_responsable = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="demandes_responsables",
    )
    source_collecte = models.CharField(
        max_length=20,
        choices=SourceCollecte.choices,
        default=SourceCollecte.AGENT,
    )
    informations_specifiques = models.JSONField(default=dict, blank=True)
    confirmation_personne = models.BooleanField(
        null=True,
        blank=True,
        default=None,
    )
    statut = models.CharField(
        max_length=30,
        choices=Statut.choices,
        default=Statut.BROUILLON,
    )
    motif_refus = models.TextField(blank=True)
    date_demande = models.DateField(default=timezone.localdate)
    cree_le = models.DateTimeField(auto_now_add=True)
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-cree_le",)

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = f"DEM-{timezone.now():%Y}-{uuid4().hex[:10].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.reference} - {self.personne}"


class DocumentDemande(models.Model):
    demande = models.ForeignKey(
        DemandeCarte,
        on_delete=models.CASCADE,
        related_name="documents",
    )
    champ_code = models.CharField(max_length=100, blank=True)
    fichier = models.FileField(upload_to="documents/demandes/")
    libelle = models.CharField(max_length=150)
    ajoute_le = models.DateTimeField(auto_now_add=True)


class SoumissionPublique(models.Model):
    campagne = models.ForeignKey(
        Campagne,
        on_delete=models.PROTECT,
        related_name="soumissions_publiques",
    )
    demande = models.OneToOneField(
        DemandeCarte,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="soumission_publique",
    )
    cle_idempotence = models.UUIDField()
    empreinte_identite = models.CharField(max_length=64)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("campagne", "cle_idempotence"),
                name="unicite_cle_soumission_publique",
            ),
            models.UniqueConstraint(
                fields=("campagne", "empreinte_identite"),
                name="unicite_identite_soumission_publique",
            ),
        ]

    @staticmethod
    def empreinte_pour_identifiant(identifiant):
        normalise = " ".join(identifiant.strip().casefold().split())
        return sha256(normalise.encode("utf-8")).hexdigest()
