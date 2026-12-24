from django.db.models import Q
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import HistoriquePersonne, Personne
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

    @action(detail=True, methods=("get",), url_path="historique")
    def historique(self, request, pk=None):
        personne = self.get_object()
        historique = HistoriquePersonne.objects.filter(
            personne=personne,
        ).select_related("utilisateur").order_by("-cree_le")
        return Response([
            {
                "id": item.pk,
                "action": item.action,
                "anciennes_valeurs": item.anciennes_valeurs,
                "nouvelles_valeurs": item.nouvelles_valeurs,
                "motif": item.motif,
                "cree_le": item.cree_le,
                "utilisateur": item.utilisateur.email,
            }
            for item in historique
        ])
