from rest_framework.routers import DefaultRouter

from .views import AppartenanceViewSet, MandatViewSet, StructureViewSet

router = DefaultRouter()
router.register("structures", StructureViewSet, basename="structure")
router.register("appartenances", AppartenanceViewSet, basename="appartenance")
router.register("mandats", MandatViewSet, basename="mandat")

urlpatterns = router.urls
