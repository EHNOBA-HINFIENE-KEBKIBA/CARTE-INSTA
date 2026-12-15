from rest_framework.routers import DefaultRouter

from .views import AttributionViewSet


router = DefaultRouter()
router.register("attributions", AttributionViewSet, basename="attribution")

urlpatterns = router.urls
