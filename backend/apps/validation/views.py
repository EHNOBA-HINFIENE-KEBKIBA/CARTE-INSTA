
from django.db.models import Q
from rest_framework import viewsets

from apps.accounts.models import User
from apps.demandes.models import DemandeCarte

from .models import (
    CorrectionDemande,
    EnregistrementValidation,
    ValidationFinale,
)
from .permissions import PeutControler, PeutValiderFinalement
from .serializers import (
    CorrectionDemandeSerializer,
    EnregistrementValidationSerializer,
    ValidationFinaleSerializer,
)


class EnregistrementValidationViewSet(viewsets.ModelViewSet):
    serializer_class = EnregistrementValidationSerializer
    permission_classes = (PeutControler,)
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        queryset = EnregistrementValidation.objects.select_related(
            "demande",
            "controleur",
            "demande__personne",
            "demande__campagne",
        )

        user = self.request.user

        if user.role in (
            User.Role.SUPER_ADMIN,
            User.Role.ADMIN,
        ):
            return queryset

        # Un contrôleur consulte l'historique des contrôles
        # qu'il a lui-même effectués.
        if user.role == User.Role.CONTROLEUR:
            return queryset.filter(
                controleur=user
            )

        return queryset.none()


class CorrectionDemandeViewSet(viewsets.ModelViewSet):
    serializer_class = CorrectionDemandeSerializer
    permission_classes = (PeutControler,)
    http_method_names = (
        "get",
        "post",
        "put",
        "patch",
        "head",
        "options",
    )

    def get_queryset(self):
        queryset = CorrectionDemande.objects.select_related(
            "demande",
            "auteur",
            "demande__personne",
            "demande__campagne",
        )

        user = self.request.user

        if user.role in (
            User.Role.SUPER_ADMIN,
            User.Role.ADMIN,
        ):
            return queryset

        if user.role == User.Role.CONTROLEUR:
            # Le contrôleur retrouve ses corrections et celles
            # concernant les demandes actuellement à corriger.
            return queryset.filter(
                Q(auteur=user)
                | Q(
                    demande__statut=DemandeCarte.Statut.A_CORRIGER
                )
            ).distinct()

        return queryset.none()


class ValidationFinaleViewSet(viewsets.ModelViewSet):
    serializer_class = ValidationFinaleSerializer
    permission_classes = (PeutValiderFinalement,)
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        queryset = ValidationFinale.objects.select_related(
            "demande",
            "responsable",
            "demande__personne",
            "demande__campagne",
        )

        user = self.request.user

        if user.role in (
            User.Role.SUPER_ADMIN,
            User.Role.ADMIN,
        ):
            return queryset

        if user.role == User.Role.RESPONSABLE_VALIDATION:
            # Un responsable consulte l'historique de ses
            # propres décisions finales.
            return queryset.filter(
                responsable=user
            )

        return queryset.none()
