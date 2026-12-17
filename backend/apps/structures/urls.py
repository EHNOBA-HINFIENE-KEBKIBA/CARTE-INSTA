from rest_framework.routers import DefaultRouter

from .views import (
    AppartenanceViewSet,
    ConfigurationStructureTypeViewSet,
    MandatViewSet,
    ModeleStructureViewSet,
    StructureViewSet,
)

router = DefaultRouter()
router.register("structures", StructureViewSet, basename="structure")
router.register("appartenances", AppartenanceViewSet, basename="appartenance")
router.register("mandats", MandatViewSet, basename="mandat")
router.register("modeles-structures", ModeleStructureViewSet, basename="modele-structure")
router.register(
    "configurations-structures",
    ConfigurationStructureTypeViewSet,
    basename="configuration-structure",
)

urlpatterns = router.urls
