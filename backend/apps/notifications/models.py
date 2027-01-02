from django.conf import settings
from django.db import models


class Notification(models.Model):
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    titre = models.CharField(max_length=150)
    message = models.TextField()
    lien = models.CharField(max_length=500, blank=True)
    lue = models.BooleanField(default=False)
    cree_le = models.DateTimeField(auto_now_add=True)
    lue_le = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ("-cree_le",)


def creer_notification(utilisateur, titre, message, lien=""):
    if utilisateur is None:
        return None
    return Notification.objects.create(
        utilisateur=utilisateur,
        titre=titre,
        message=message,
        lien=lien,
    )
