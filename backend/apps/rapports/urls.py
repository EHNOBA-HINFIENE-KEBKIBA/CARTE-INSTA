from django.urls import path

from .views import RapportExportView, TableauDeBordView, VueCentraliseeView

urlpatterns = [
    path("rapports/tableau-de-bord/", TableauDeBordView.as_view(), name="tableau-de-bord"),
    path("rapports/export/", RapportExportView.as_view(), name="rapport-export"),
    path("rapports/vue-centralisee/", VueCentraliseeView.as_view(), name="vue-centralisee"),
]
