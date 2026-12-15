from rest_framework.routers import DefaultRouter

from .views import ParametreSystemeViewSet

router = DefaultRouter()
router.register("parametres", ParametreSystemeViewSet, basename="parametre")

urlpatterns = router.urls
