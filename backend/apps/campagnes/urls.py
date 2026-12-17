from rest_framework.routers import DefaultRouter

from django.urls import path

from .public_views import FormulairePublicCampagneView
from .views import (
    AffectationCampagneViewSet,
    CampagneViewSet,
    ElementCampagneAutoriseViewSet,
)


router = DefaultRouter()
router.register("campagnes", CampagneViewSet, basename="campagne")
router.register(
    "affectations-campagnes",
    AffectationCampagneViewSet,
    basename="affectation-campagne",
)
router.register(
    "elements-campagne-autorises",
    ElementCampagneAutoriseViewSet,
    basename="element-campagne-autorise",
)

urlpatterns = router.urls
urlpatterns += [
    path(
        "public/campagnes/<uuid:jeton>/",
        FormulairePublicCampagneView.as_view(),
        name="formulaire-public-campagne",
    ),
]