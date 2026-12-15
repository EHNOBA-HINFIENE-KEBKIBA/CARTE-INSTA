from django.contrib import admin

from .models import AffectationCampagne, Campagne


class AffectationCampagneInline(admin.TabularInline):
    model = AffectationCampagne
    extra = 1


@admin.register(Campagne)
class CampagneAdmin(admin.ModelAdmin):
    list_display = (
        "reference",
        "nom",
        "type_carte",
        "date_debut",
        "date_fin",
        "statut",
    )
    list_filter = ("statut", "type_carte")
    search_fields = ("reference", "nom", "description")
    readonly_fields = ("reference", "cree_le", "modifie_le")
    inlines = (AffectationCampagneInline,)