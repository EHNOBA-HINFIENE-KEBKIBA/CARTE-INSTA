from django.contrib import admin

from .models import CorrectionDemande, EnregistrementValidation, ValidationFinale


@admin.register(EnregistrementValidation)
class EnregistrementValidationAdmin(admin.ModelAdmin):
    list_display = ("demande", "controleur", "decision", "cree_le")
    list_filter = ("decision",)
    readonly_fields = ("demande", "controleur", "decision", "commentaire", "cree_le")


@admin.register(CorrectionDemande)
class CorrectionDemandeAdmin(admin.ModelAdmin):
    list_display = ("demande", "champ_concerne", "resolue", "cree_le")
    list_filter = ("resolue",)


@admin.register(ValidationFinale)
class ValidationFinaleAdmin(admin.ModelAdmin):
    list_display = ("demande", "responsable", "decision", "cree_le")
    list_filter = ("decision",)
    readonly_fields = ("demande", "responsable", "decision", "commentaire", "cree_le")
