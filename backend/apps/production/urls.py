from rest_framework.routers import DefaultRouter

from .views import (
    ElementProductionViewSet,
    LotProductionViewSet,
    ReimpressionViewSet,
)


router = DefaultRouter()
router.register("lots-production", LotProductionViewSet, basename="lot-production")
router.register("elements-production", ElementProductionViewSet, basename="element-production")
router.register("reimpressions", ReimpressionViewSet, basename="reimpression")

urlpatterns = router.urls
