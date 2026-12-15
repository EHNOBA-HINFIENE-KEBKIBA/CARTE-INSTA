from django.contrib import admin

from .models import ElementProduction, LotProduction, Reimpression


class ElementProductionInline(admin.TabularInline):
    model = ElementProduction
    extra = 0


@admin.register(LotProduction)
class LotProductionAdmin(admin.ModelAdmin):
    list_display = ("reference", "type_carte", "nombre_cartes", "statut", "responsable")
    list_filter = ("statut", "type_carte")
    search_fields = ("reference",)
    readonly_fields = ("reference", "cree_le")
    inlines = (ElementProductionInline,)


@admin.register(Reimpression)
class ReimpressionAdmin(admin.ModelAdmin):
    list_display = ("attribution", "motif", "utilisateur", "cree_le")
