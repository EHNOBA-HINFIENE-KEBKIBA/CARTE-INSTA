from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import DemandeCarte, DocumentDemande
from .serializers import DemandeCarteSerializer, DocumentDemandeSerializer


class DemandeCarteViewSet(viewsets.ModelViewSet):
    queryset = DemandeCarte.objects.all()
    serializer_class = DemandeCarteSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        queryset = super().get_queryset()
        recherche = self.request.query_params.get("recherche", "").strip()
        statut = self.request.query_params.get("statut", "").strip()

        if recherche:
            queryset = queryset.filter(
                Q(reference__icontains=recherche)
                | Q(personne__nom__icontains=recherche)
                | Q(personne__prenoms__icontains=recherche)
            )
        if statut:
            queryset = queryset.filter(statut=statut)

        return queryset.distinct()


class DocumentDemandeViewSet(viewsets.ModelViewSet):
    queryset = DocumentDemande.objects.all()
    serializer_class = DocumentDemandeSerializer
    permission_classes = (IsAuthenticated,)
