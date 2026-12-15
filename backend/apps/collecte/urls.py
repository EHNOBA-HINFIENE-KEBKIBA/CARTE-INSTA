from rest_framework.routers import DefaultRouter

from .views import OperationSynchronisationViewSet

router = DefaultRouter()
router.register(
    "synchronisations",
    OperationSynchronisationViewSet,
    basename="synchronisation",
)

urlpatterns = router.urls
