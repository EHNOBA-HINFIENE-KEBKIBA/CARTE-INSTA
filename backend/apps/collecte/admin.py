from django.contrib import admin

from .models import OperationSynchronisation


@admin.register(OperationSynchronisation)
class OperationSynchronisationAdmin(admin.ModelAdmin):
    list_display = (
        "identifiant_operation",
        "agent",
        "campagne",
        "type_operation",
        "statut",
        "recue_le",
    )
    list_filter = ("statut", "type_operation", "campagne")
    readonly_fields = (
        "identifiant_operation",
        "agent",
        "campagne",
        "type_operation",
        "donnees",
        "statut",
        "resultat_serveur",
        "empreinte_photographie",
        "erreur",
        "recue_le",
        "traitee_le",
    )
