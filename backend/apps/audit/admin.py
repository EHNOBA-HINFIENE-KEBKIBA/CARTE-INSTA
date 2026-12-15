from django.contrib import admin

from .models import JournalActivite


@admin.register(JournalActivite)
class JournalActiviteAdmin(admin.ModelAdmin):
    list_display = ("utilisateur", "action", "chemin", "code_reponse", "adresse_ip", "cree_le")
    list_filter = ("action", "code_reponse")
    readonly_fields = ("utilisateur", "action", "chemin", "code_reponse", "adresse_ip", "cree_le")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
