from django.contrib import admin

from .models import ImportationPersonnes


@admin.register(ImportationPersonnes)
class ImportationPersonnesAdmin(admin.ModelAdmin):
    list_display = ("fichier_source", "utilisateur", "statut", "cree_le", "importe_le")
    list_filter = ("statut", "cree_le")
    readonly_fields = (
        "fichier_source", "utilisateur", "lignes", "erreurs",
        "avertissements", "statut", "cree_le", "importe_le",
    )
