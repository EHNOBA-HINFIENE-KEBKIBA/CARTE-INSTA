from django.contrib import admin

from .models import HistoriquePersonne, IdentifiantPersonne, Personne


class IdentifiantPersonneInline(admin.TabularInline):
    model = IdentifiantPersonne
    extra = 0


@admin.register(Personne)
class PersonneAdmin(admin.ModelAdmin):
    list_display = ("identifiant_interne", "nom", "prenoms", "telephone", "statut")
    list_filter = ("statut", "sexe")
    search_fields = ("identifiant_interne", "nom", "prenoms", "telephone")
    readonly_fields = ("identifiant_interne", "cree_le", "modifie_le")
    inlines = (IdentifiantPersonneInline,)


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
