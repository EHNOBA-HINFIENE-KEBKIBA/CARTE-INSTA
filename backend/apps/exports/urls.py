from django.urls import path

from .views import ExporterAttributionsView, HistoriqueExportsView

urlpatterns = [
    path("exports/attributions.csv", ExporterAttributionsView.as_view(), name="export-attributions-csv"),
    path("exports/attributions/", ExporterAttributionsView.as_view(), name="export-attributions"),
    path("exports/historique/", HistoriqueExportsView.as_view(), name="historique-exports"),
]
