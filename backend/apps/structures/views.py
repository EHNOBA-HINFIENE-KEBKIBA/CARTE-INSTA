from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import Appartenance, Mandat, Structure
from .serializers import AppartenanceSerializer, MandatSerializer, StructureSerializer


class StructureViewSet(viewsets.ModelViewSet):
    queryset = Structure.objects.all()
    serializer_class = StructureSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        queryset = super().get_queryset()
        recherche = self.request.query_params.get("recherche", "").strip()
        if recherche:
            queryset = queryset.filter(
                nom__icontains=recherche
            ) | queryset.filter(code__icontains=recherche)
        return queryset.distinct()


class AppartenanceViewSet(viewsets.ModelViewSet):
    queryset = Appartenance.objects.all()
    serializer_class = AppartenanceSerializer
    permission_classes = (IsAuthenticated,)


class MandatViewSet(viewsets.ModelViewSet):
    queryset = Mandat.objects.all()
    serializer_class = MandatSerializer
    permission_classes = (IsAuthenticated,)
