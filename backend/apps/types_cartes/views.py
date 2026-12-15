from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import TypeCarte
from .serializers import TypeCarteSerializer


class TypeCarteViewSet(viewsets.ModelViewSet):
    queryset = TypeCarte.objects.all()
    serializer_class = TypeCarteSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        queryset = super().get_queryset()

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