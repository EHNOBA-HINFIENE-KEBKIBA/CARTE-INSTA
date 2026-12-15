from django.contrib import admin

from .models import Appartenance, Mandat, Structure


@admin.register(Structure)
class StructureAdmin(admin.ModelAdmin):
    list_display = ("code", "nom", "type_structure", "structure_parente", "active")
    list_filter = ("type_structure", "active")
    search_fields = ("code", "nom")


@admin.register(Appartenance)
class AppartenanceAdmin(admin.ModelAdmin):
    list_display = ("personne", "structure", "fonction", "date_debut", "date_fin", "active")
    list_filter = ("active",)


@admin.register(Mandat)
class MandatAdmin(admin.ModelAdmin):
    list_display = ("personne", "organisation", "fonction", "date_debut", "date_fin_prevue", "statut")
    list_filter = ("statut",)
