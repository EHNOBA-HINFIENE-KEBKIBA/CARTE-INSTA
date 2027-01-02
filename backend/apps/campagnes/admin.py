from django.contrib import admin

from apps.types_cartes.models import TypeCarte
from .models import AffectationCampagne, Campagne
from .serializers import snapshot_formulaire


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
    readonly_fields = (
        "reference",
        "formulaire_version",
        "formulaire_snapshot",
        "cree_le",
        "modifie_le",
    )
    inlines = (AffectationCampagneInline,)

    def get_readonly_fields(self, request, obj=None):
        fields = list(super().get_readonly_fields(request, obj))
        if obj and (
            obj.formulaire_snapshot
            or obj.statut in (Campagne.Statut.ACTIVE, Campagne.Statut.SUSPENDUE)
        ):
            fields.append("type_carte")
        return tuple(fields)

    def save_model(self, request, obj, form, change):
        if obj.statut == Campagne.Statut.ACTIVE and not obj.formulaire_snapshot:
            obj.formulaire_snapshot = snapshot_formulaire(obj.type_carte)
            obj.formulaire_version = obj.type_carte.configuration_version
        super().save_model(request, obj, form, change)