from django.contrib import admin

from .models import Attribution, HistoriqueAttribution


class HistoriqueAttributionInline(admin.TabularInline):
    model = HistoriqueAttribution
    extra = 0
    readonly_fields = (
        "utilisateur",
        "ancien_statut",
        "nouveau_statut",
        "motif",
        "cree_le",
    )


@admin.register(Attribution)
class AttributionAdmin(admin.ModelAdmin):
    list_display = (
        "reference",
        "personne",
        "type_carte",
        "numero_carte",
        "statut",
        "date_fin_validite",
    )
    list_filter = ("statut", "type_carte")
    search_fields = (
        "reference",
        "numero_carte",
        "personne__nom",
        "personne__prenoms",
    )
    readonly_fields = ("reference", "cree_le", "modifie_le")
    inlines = (HistoriqueAttributionInline,)
