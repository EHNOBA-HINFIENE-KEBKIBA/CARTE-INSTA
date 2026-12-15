from django.contrib import admin

from .models import Delivrance


@admin.register(Delivrance)
class DelivranceAdmin(admin.ModelAdmin):
    list_display = (
        "attribution",
        "beneficiaire_identifie",
        "date_remise",
        "agent",
        "statut",
    )
    list_filter = ("statut",)
