from django.conf import settings
from django.db import models


class ParametreSysteme(models.Model):
    cle = models.SlugField(max_length=100, unique=True)
    valeur = models.JSONField()
    description = models.CharField(max_length=300, blank=True)
    modifie_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="parametres_modifies",
    )
    modifie_le = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("cle",)

    def __str__(self):
        return self.cle
