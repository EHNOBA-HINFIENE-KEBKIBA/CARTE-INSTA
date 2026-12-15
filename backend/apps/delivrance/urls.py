from rest_framework.routers import DefaultRouter

from .views import DelivranceViewSet


router = DefaultRouter()
router.register("delivrances", DelivranceViewSet, basename="delivrance")

urlpatterns = router.urls
