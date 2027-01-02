from django.contrib import admin

from .models import (
    HistoriquePersonne,
    IdentifiantPersonne,
    Personne,
    PersonneCampagne,
)


class IdentifiantPersonneInline(admin.TabularInline):
    model = IdentifiantPersonne
    extra = 0


class PersonneCampagneInline(admin.TabularInline):
    model = PersonneCampagne
    extra = 0
    readonly_fields = ("associe_par", "cree_le")


@admin.register(Personne)
class PersonneAdmin(admin.ModelAdmin):
    list_display = (
        "identifiant_interne",
        "nom",
        "prenoms",
        "telephone",
        "statut",
        "campagne_origine",
    )
    list_filter = ("statut", "sexe")
    search_fields = ("identifiant_interne", "nom", "prenoms", "telephone")
    readonly_fields = ("identifiant_interne", "cree_le", "modifie_le")
    inlines = (IdentifiantPersonneInline, PersonneCampagneInline)

    @admin.display(description="Campagne d'origine")
    def campagne_origine(self, obj):
        association = obj.campagnes_associees.filter(
            nature=PersonneCampagne.Nature.ORIGINE,
        ).select_related("campagne").first()
        return association.campagne if association else "LEGACY_SANS_CAMPAGNE"

    def save_formset(self, request, form, formset, change):
        if formset.model is not PersonneCampagne:
            return super().save_formset(request, form, formset, change)

        instances = formset.save(commit=False)
        for instance in formset.deleted_objects:
            instance.delete()
        for instance in instances:
            if instance.associe_par_id is None:
                instance.associe_par = request.user
            instance.save()
        formset.save_m2m()


@admin.register(HistoriquePersonne)
class HistoriquePersonneAdmin(admin.ModelAdmin):
    list_display = ("personne", "action", "utilisateur", "cree_le")
    list_filter = ("action",)
    readonly_fields = (
        "personne",
        "utilisateur",
        "action",
        "anciennes_valeurs",
        "nouvelles_valeurs",
        "motif",
        "cree_le",
    )
