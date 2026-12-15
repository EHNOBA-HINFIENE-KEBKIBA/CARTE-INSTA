from rest_framework.routers import DefaultRouter

from .views import AffectationCampagneViewSet, CampagneViewSet


router = DefaultRouter()
router.register("campagnes", CampagneViewSet, basename="campagne")
router.register(
    "affectations-campagnes",
    AffectationCampagneViewSet,
    basename="affectation-campagne",
)

urlpatterns = router.urls