
from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import User
from .models import (
    AffectationCampagne,
    Campagne,
    ElementCampagneAutorise,
)
from .serializers import (
    AffectationCampagneSerializer,
    CampagneSerializer,
    ElementCampagneAutoriseSerializer,
)


class CampagnePermission(BasePermission):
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

        return (
            request.method in SAFE_METHODS
            or request.user.role in (
                User.Role.SUPER_ADMIN,
                User.Role.ADMIN,
            )
        )


class CampagneViewSet(viewsets.ModelViewSet):
    queryset = Campagne.objects.all()
    serializer_class = CampagneSerializer
    permission_classes = (CampagnePermission,)

    def get_queryset(self):
        queryset = super().get_queryset()

        if self.request.user.role == User.Role.AGENT:
            queryset = queryset.filter(
                affectations__agent=self.request.user
            )

        recherche = self.request.query_params.get(
            "recherche", ""
        ).strip()

        if recherche:
            queryset = queryset.filter(
                Q(nom__icontains=recherche)
                | Q(reference__icontains=recherche)
            )

        statut = self.request.query_params.get("statut")

        if statut:
            queryset = queryset.filter(statut=statut)

        return queryset.distinct()


class AffectationCampagneViewSet(viewsets.ModelViewSet):
    queryset = AffectationCampagne.objects.select_related(
        "campagne",
        "agent",
    )
    serializer_class = AffectationCampagneSerializer
    permission_classes = (CampagnePermission,)

    def get_queryset(self):
        queryset = super().get_queryset()

        if self.request.user.role == User.Role.AGENT:
            queryset = queryset.filter(
                agent=self.request.user
            )

        return queryset.distinct()


class ElementCampagneAutoriseViewSet(viewsets.ModelViewSet):
    queryset = ElementCampagneAutorise.objects.select_related(
        "campagne",
        "structure",
    )
    serializer_class = ElementCampagneAutoriseSerializer
    permission_classes = (CampagnePermission,)

    def get_queryset(self):
        queryset = super().get_queryset()

        if self.request.user.role == User.Role.AGENT:
            queryset = queryset.filter(
                campagne__affectations__agent=self.request.user
            )

        campagne = self.request.query_params.get("campagne")

        if campagne:
            queryset = queryset.filter(
                campagne_id=campagne
            )

        return queryset.distinct()
