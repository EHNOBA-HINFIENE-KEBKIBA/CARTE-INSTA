from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import Personne
from .serializers import PersonneSerializer


class PersonneViewSet(viewsets.ModelViewSet):
    queryset = Personne.objects.all()
    serializer_class = PersonneSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        queryset = super().get_queryset()
        recherche = self.request.query_params.get("recherche", "").strip()
        if recherche:
            identifiants = Q(identifiants__valeur__icontains=recherche)
            queryset = queryset.filter(
                identifiants
                | Q(nom__icontains=recherche)
                | Q(prenoms__icontains=recherche)
                | Q(telephone__icontains=recherche)
                | Q(email__icontains=recherche)
                | Q(identifiant_interne__icontains=recherche)
            ).distinct()
        return queryset
