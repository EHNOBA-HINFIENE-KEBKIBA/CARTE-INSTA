from django.contrib import admin

from .models import EnregistrementExport


@admin.register(EnregistrementExport)
class EnregistrementExportAdmin(admin.ModelAdmin):
    list_display = ("reference", "utilisateur", "format_fichier", "nombre_lignes", "cree_le")
    list_filter = ("format_fichier", "cree_le")
    readonly_fields = (
        "reference", "campagne", "type_carte", "utilisateur",
        "format_fichier", "nombre_lignes", "cree_le",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
