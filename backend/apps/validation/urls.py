from rest_framework.routers import DefaultRouter

from .views import (
    CorrectionDemandeViewSet,
    EnregistrementValidationViewSet,
    ValidationFinaleViewSet,
)

router = DefaultRouter()
router.register("controles", EnregistrementValidationViewSet, basename="controle")
router.register("corrections", CorrectionDemandeViewSet, basename="correction")
router.register("validations-finales", ValidationFinaleViewSet, basename="validation-finale")

urlpatterns = router.urls
