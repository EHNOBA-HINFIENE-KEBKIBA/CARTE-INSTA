from django.contrib import admin

from .models import FichierLie


@admin.register(FichierLie)
class FichierLieAdmin(admin.ModelAdmin):
    list_display = ("libelle", "type_fichier", "personne", "demande", "ajoute_par", "ajoute_le")
    list_filter = ("type_fichier", "ajoute_le")
    readonly_fields = ("ajoute_par", "ajoute_le")
