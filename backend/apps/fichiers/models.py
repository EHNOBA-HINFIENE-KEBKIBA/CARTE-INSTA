from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne


def valider_fichier(fichier):
    extensions_autorisees = {".pdf", ".jpg", ".jpeg", ".png"}
    if Path(fichier.name).suffix.lower() not in extensions_autorisees:
        raise ValidationError("Format de fichier non autorisé.")
    if fichier.size > 10 * 1024 * 1024:
        raise ValidationError("La taille maximale autorisée est de 10 Mo.")


class FichierLie(models.Model):
    class TypeFichier(models.TextChoices):
        PHOTOGRAPHIE = "PHOTOGRAPHIE", "Photographie"
        JUSTIFICATIF = "JUSTIFICATIF", "Document justificatif"

    personne = models.ForeignKey(
        Personne,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="fichiers",
    )
    demande = models.ForeignKey(
        DemandeCarte,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="fichiers_lies",
    )
    type_fichier = models.CharField(max_length=20, choices=TypeFichier.choices)
    libelle = models.CharField(max_length=150)
    fichier = models.FileField(
        upload_to="fichiers/%Y/%m/",
        validators=(valider_fichier,),
    )
    ajoute_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="fichiers_ajoutes",
    )
    ajoute_le = models.DateTimeField(auto_now_add=True)

    def clean(self):
        if bool(self.personne_id) == bool(self.demande_id):
            raise ValidationError(
                "Un fichier doit être lié à une personne ou à une demande, mais pas aux deux."
            )
        if self.type_fichier == self.TypeFichier.PHOTOGRAPHIE:
            if not self.personne_id:
                raise ValidationError({
                    "personne": "Une photographie doit être liée à une personne.",
                })
            if Path(self.fichier.name).suffix.lower() not in {".jpg", ".jpeg", ".png"}:
                raise ValidationError({
                    "fichier": "Une photographie doit être au format JPEG ou PNG.",
                })

    def __str__(self):
        return self.libelle
