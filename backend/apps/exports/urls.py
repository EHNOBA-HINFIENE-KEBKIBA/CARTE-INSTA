from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    ExporterAttributionsView,
    ExporterDemandesView,
    ApercuExportView,
    HistoriqueExportsView,
    ProfilExportViewSet,
)

router = DefaultRouter()
router.register("exports/profils", ProfilExportViewSet, basename="profil-export")

urlpatterns = router.urls + [
    path("exports/apercu/", ApercuExportView.as_view(), name="apercu-export"),
    path("exports/attributions.csv", ExporterAttributionsView.as_view(), name="export-attributions-csv"),
    path("exports/demandes.csv", ExporterDemandesView.as_view(), name="export-demandes-csv"),
    path("exports/attributions/", ExporterAttributionsView.as_view(), name="export-attributions"),
    path("exports/historique/", HistoriqueExportsView.as_view(), name="historique-exports"),
]
