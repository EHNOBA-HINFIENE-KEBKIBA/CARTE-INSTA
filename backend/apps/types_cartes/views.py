from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import BasePermission, IsAuthenticated, SAFE_METHODS

from apps.accounts.models import User
from .models import TypeCarte
from .serializers import TypeCarteSerializer


class TypeCartePermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role == User.Role.AGENT:
            return (
                request.user.is_active
                and request.user.account_status == User.AccountStatus.ACTIVE
                and request.method in SAFE_METHODS
            )
        return True


class TypeCarteViewSet(viewsets.ModelViewSet):
    queryset = TypeCarte.objects.all()
    serializer_class = TypeCarteSerializer
    permission_classes = (IsAuthenticated, TypeCartePermission)

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == User.Role.AGENT:
            queryset = queryset.filter(
                campagnes__affectations__agent=self.request.user,
            )

        recherche = self.request.query_params.get(
            "recherche",
            "",
        ).strip()

        if recherche:
            queryset = queryset.filter(
                Q(nom__icontains=recherche)
                | Q(code__icontains=recherche)
                | Q(description__icontains=recherche)
            )

        actifs_seulement = self.request.query_params.get(
            "actifs",
            "",
        )

        if actifs_seulement.lower() == "true":
            queryset = queryset.filter(actif=True)

        return queryset.distinct()