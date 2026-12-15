from django.urls import path

from .views import (
    ApercuImportationView,
    ConfirmerImportationView,
    MesImportationsView,
    ModeleImportationView,
)

urlpatterns = [
    path("importations/personnes/modele/", ModeleImportationView.as_view(), name="modele-importation-personnes"),
    path("importations/personnes/apercu/", ApercuImportationView.as_view(), name="apercu-importation-personnes"),
    path("importations/personnes/<int:pk>/confirmer/", ConfirmerImportationView.as_view(), name="confirmer-importation-personnes"),
    path("importations/personnes/", MesImportationsView.as_view(), name="mes-importations-personnes"),
]
