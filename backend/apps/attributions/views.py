from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import Attribution
from .serializers import AttributionSerializer


class AttributionViewSet(viewsets.ModelViewSet):
    queryset = Attribution.objects.all()
    serializer_class = AttributionSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        queryset = super().get_queryset()
        recherche = self.request.query_params.get("recherche", "").strip()
        statut = self.request.query_params.get("statut", "").strip()

        if recherche:
            queryset = queryset.filter(
                Q(reference__icontains=recherche)
                | Q(numero_carte__icontains=recherche)
                | Q(personne__nom__icontains=recherche)
                | Q(personne__prenoms__icontains=recherche)
            )
        if statut:
            queryset = queryset.filter(statut=statut)
        return queryset.distinct()
