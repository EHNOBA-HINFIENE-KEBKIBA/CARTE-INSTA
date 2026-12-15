from rest_framework.routers import DefaultRouter

from .views import JournalActiviteViewSet

router = DefaultRouter()
router.register("journal", JournalActiviteViewSet, basename="journal")

urlpatterns = router.urls
