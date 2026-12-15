from django.urls import path

from .views import TableauDeBordView

urlpatterns = [
    path("rapports/tableau-de-bord/", TableauDeBordView.as_view(), name="tableau-de-bord"),
]
