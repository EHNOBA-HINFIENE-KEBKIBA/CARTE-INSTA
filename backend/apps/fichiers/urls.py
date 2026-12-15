from rest_framework.routers import DefaultRouter

from .views import FichierLieViewSet

router = DefaultRouter()
router.register("fichiers", FichierLieViewSet, basename="fichier")

urlpatterns = router.urls
