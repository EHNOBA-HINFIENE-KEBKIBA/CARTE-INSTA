from rest_framework import viewsets

from .models import CorrectionDemande, EnregistrementValidation, ValidationFinale
from .permissions import PeutControler, PeutValiderFinalement
from .serializers import (
    CorrectionDemandeSerializer,
    EnregistrementValidationSerializer,
    ValidationFinaleSerializer,
)


class EnregistrementValidationViewSet(viewsets.ModelViewSet):
    queryset = EnregistrementValidation.objects.select_related(
        "demande", "controleur"
    )
    serializer_class = EnregistrementValidationSerializer
    permission_classes = (PeutControler,)
    http_method_names = ("get", "post", "head", "options")


class CorrectionDemandeViewSet(viewsets.ModelViewSet):
    queryset = CorrectionDemande.objects.select_related("demande", "auteur")
    serializer_class = CorrectionDemandeSerializer
    permission_classes = (PeutControler,)


class ValidationFinaleViewSet(viewsets.ModelViewSet):
    queryset = ValidationFinale.objects.select_related("demande", "responsable")
    serializer_class = ValidationFinaleSerializer
    permission_classes = (PeutValiderFinalement,)
    http_method_names = ("get", "post", "head", "options")
