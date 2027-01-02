from django.contrib import admin

from .models import DemandeCarte, DocumentDemande


class DocumentDemandeInline(admin.TabularInline):
    model = DocumentDemande
    extra = 0


@admin.register(DemandeCarte)
class DemandeCarteAdmin(admin.ModelAdmin):
    list_display = (
        "reference",
        "personne",
        "type_carte",
        "motif",
        "confirmation_personne",
        "statut",
        "date_demande",
    )
    list_filter = (
        "statut",
        "origine",
        "motif",
        "type_carte",
        "confirmation_personne",
    )
    search_fields = ("reference", "personne__nom", "personne__prenoms")
    readonly_fields = ("reference", "cree_le", "modifie_le")
    inlines = (DocumentDemandeInline,)
