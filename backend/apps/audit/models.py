from django.conf import settings
from django.db import models


class JournalActivite(models.Model):
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="journal_activites",
    )
    action = models.CharField(max_length=20)
    chemin = models.CharField(max_length=500)
    code_reponse = models.PositiveSmallIntegerField()
    adresse_ip = models.GenericIPAddressField(blank=True, null=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-cree_le",)

