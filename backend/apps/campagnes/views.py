from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import AffectationCampagne, Campagne
from .serializers import (
    AffectationCampagneSerializer,
    CampagneSerializer,
)


class CampagneViewSet(viewsets.ModelViewSet):
    queryset = Campagne.objects.all()
    serializer_class = CampagneSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        queryset = super().get_queryset()
        recherche = self.request.query_params.get("recherche", "").strip()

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
    queryset = AffectationCampagne.objects.all()
    serializer_class = AffectationCampagneSerializer
    permission_classes = (IsAuthenticated,)