from django.contrib import admin

from .models import ParametreSysteme


@admin.register(ParametreSysteme)
class ParametreSystemeAdmin(admin.ModelAdmin):
    list_display = ("cle", "description", "modifie_par", "modifie_le")
    search_fields = ("cle", "description")
    readonly_fields = ("modifie_par", "modifie_le")
