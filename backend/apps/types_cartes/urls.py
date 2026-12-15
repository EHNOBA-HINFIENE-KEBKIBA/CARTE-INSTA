from rest_framework.routers import DefaultRouter

from .views import TypeCarteViewSet


router = DefaultRouter()
router.register(
    "types-cartes",
    TypeCarteViewSet,
    basename="type-carte",
)

urlpatterns = router.urls