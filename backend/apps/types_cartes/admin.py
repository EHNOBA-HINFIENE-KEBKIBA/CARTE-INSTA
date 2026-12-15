from django.contrib import admin

from .models import ChampCarte, TypeCarte


class ChampCarteInline(admin.TabularInline):
    model = ChampCarte
    extra = 1


@admin.register(TypeCarte)
class TypeCarteAdmin(admin.ModelAdmin):
    list_display = (
        "code",
        "nom",
        "photographie_obligatoire",
        "duree_validite_jours",
        "actif",
    )
    list_filter = ("actif",)
    search_fields = ("code", "nom", "description")
    readonly_fields = ("cree_le", "modifie_le")
    inlines = (ChampCarteInline,)