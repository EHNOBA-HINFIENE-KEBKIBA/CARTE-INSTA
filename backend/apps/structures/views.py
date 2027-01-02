from rest_framework import status, viewsets
from rest_framework.permissions import BasePermission, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.decorators import action

from apps.accounts.models import User
from apps.campagnes.models import Campagne
from apps.campagnes.services import structures_autorisees_pour_campagne
from .models import (
    Appartenance,
    ConfigurationStructureType,
    Mandat,
    ModeleStructure,
    Structure,
)
from .serializers import (
    AppartenanceSerializer,
    ConfigurationStructureTypeSerializer,
    MandatSerializer,
    ModeleStructureSerializer,
    StructureSerializer,
)


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if (
            request.user.role == User.Role.AGENT
            and (
                not request.user.is_active
                or request.user.account_status != User.AccountStatus.ACTIVE
            )
        ):
            return False
        if request.method in SAFE_METHODS:
            return True
        return request.user.role in (User.Role.SUPER_ADMIN, User.Role.ADMIN)


class StructureViewSet(viewsets.ModelViewSet):
    queryset = Structure.objects.all()
    serializer_class = StructureSerializer
    permission_classes = (IsAdminOrReadOnly,)

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == User.Role.AGENT:
            campagnes = Campagne.objects.filter(
                affectations__agent=self.request.user,
            ).select_related("type_carte")
            structures_autorisees = set()
            for campagne in campagnes:
                structures_autorisees.update(
                    structures_autorisees_pour_campagne(campagne).values_list(
                        "pk",
                        flat=True,
                    )
                )
            queryset = queryset.filter(pk__in=structures_autorisees)
        recherche = self.request.query_params.get("recherche", "").strip()
        if recherche:
            queryset = queryset.filter(
                nom__icontains=recherche
            ) | queryset.filter(code__icontains=recherche)
        return queryset.distinct()


class ModeleStructureViewSet(viewsets.ModelViewSet):
    queryset = ModeleStructure.objects.all()
    serializer_class = ModeleStructureSerializer
    permission_classes = (IsAdminOrReadOnly,)


class ConfigurationStructureTypeViewSet(viewsets.ModelViewSet):
    queryset = ConfigurationStructureType.objects.select_related(
        "type_carte",
        "modele_origine",
    )
    serializer_class = ConfigurationStructureTypeSerializer
    permission_classes = (IsAdminOrReadOnly,)


class AppartenanceViewSet(viewsets.ModelViewSet):
    queryset = Appartenance.objects.all()
    serializer_class = AppartenanceSerializer
    permission_classes = (IsAdminOrReadOnly,)


class MandatViewSet(viewsets.ModelViewSet):
    queryset = Mandat.objects.all()
    serializer_class = MandatSerializer
    permission_classes = (IsAdminOrReadOnly,)
