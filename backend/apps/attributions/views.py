
from django.db.models import Q
from rest_framework import viewsets

from apps.accounts.models import User

from .models import Attribution
from .permissions import PeutGererAttribution
from .serializers import AttributionSerializer


class AttributionViewSet(viewsets.ModelViewSet):
    queryset = Attribution.objects.select_related(
        "personne",
        "type_carte",
        "demande_origine",
        "campagne",
        "attribution_remplacee",
    ).prefetch_related(
        "historique",
    )

    serializer_class = AttributionSerializer
    permission_classes = (PeutGererAttribution,)

    http_method_names = (
        "get",
        "post",
        "patch",
        "head",
        "options",
    )

    def get_queryset(self):
        queryset = super().get_queryset()
        role = self.request.user.role

        if role == User.Role.RESPONSABLE_PRODUCTION:
            queryset = queryset.filter(
                statut__in=(
                    Attribution.Statut.PRETE_PRODUCTION,
                    Attribution.Statut.EN_PRODUCTION,
                    Attribution.Statut.PRODUITE,
                )
            )

        elif role == User.Role.AGENT_DELIVRANCE:
            queryset = queryset.filter(
                statut__in=(
                    Attribution.Statut.PRETE_DELIVRANCE,
                    Attribution.Statut.DELIVREE,
                    Attribution.Statut.ACTIVE,
                )
            )

        recherche = self.request.query_params.get(
            "recherche", ""
        ).strip()

        statut = self.request.query_params.get(
            "statut", ""
        ).strip()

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
