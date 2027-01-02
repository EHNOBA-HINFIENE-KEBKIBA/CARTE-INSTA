from django.contrib import admin

from apps.campagnes.models import Campagne
from .models import ChampCarte, TypeCarte


class ChampCarteInline(admin.TabularInline):
    model = ChampCarte
    extra = 1

    @staticmethod
    def _locked(obj):
        return obj and Campagne.objects.filter(
            type_carte=obj,
            statut__in=(Campagne.Statut.ACTIVE, Campagne.Statut.SUSPENDUE),
        ).exists()

    def has_add_permission(self, request, obj=None):
        return not self._locked(obj) and super().has_add_permission(request, obj)

    def has_change_permission(self, request, obj=None):
        return not self._locked(obj) and super().has_change_permission(request, obj)

    def has_delete_permission(self, request, obj=None):
        return not self._locked(obj) and super().has_delete_permission(request, obj)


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

    def get_readonly_fields(self, request, obj=None):
        fields = list(super().get_readonly_fields(request, obj))
        if obj and Campagne.objects.filter(
            type_carte=obj,
            statut__in=(Campagne.Statut.ACTIVE, Campagne.Statut.SUSPENDUE),
        ).exists():
            fields.extend(("photographie_obligatoire", "documents_obligatoires"))
        return tuple(fields)