from rest_framework.routers import DefaultRouter

from .views import DemandeCarteViewSet, DocumentDemandeViewSet


router = DefaultRouter()
router.register("demandes-cartes", DemandeCarteViewSet, basename="demande-carte")
router.register("documents-demandes", DocumentDemandeViewSet, basename="document-demande")

urlpatterns = router.urls
