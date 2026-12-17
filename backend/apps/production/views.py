
from rest_framework import viewsets

from .models import (
    ElementProduction,
    LotProduction,
    Reimpression,
)

from .permissions import PeutGererProduction

from .serializers import (
    ElementProductionSerializer,
    LotProductionSerializer,
    ReimpressionSerializer,
)


class LotProductionViewSet(viewsets.ModelViewSet):
    """
    Gestion des lots de production.
    """

    queryset = LotProduction.objects.select_related(
        "type_carte",
        "campagne",
        "responsable",
    ).prefetch_related(
        "elements",
    )

    serializer_class = LotProductionSerializer
    permission_classes = (PeutGererProduction,)

    http_method_names = (
        "get",
        "post",
        "patch",
        "head",
        "options",
    )


class ElementProductionViewSet(viewsets.ModelViewSet):
    """
    Gestion des éléments individuels d'un lot.
    """

    queryset = ElementProduction.objects.select_related(
        "lot",
        "lot__responsable",
        "attribution",
    )

    serializer_class = ElementProductionSerializer
    permission_classes = (PeutGererProduction,)

    http_method_names = (
        "get",
        "post",
        "patch",
        "head",
        "options",
    )


class ReimpressionViewSet(viewsets.ModelViewSet):
    """
    Gestion des demandes de réimpression.
    """

    queryset = Reimpression.objects.select_related(
        "attribution",
        "element_production",
        "element_production__lot",
        "utilisateur",
    )

    serializer_class = ReimpressionSerializer
    permission_classes = (PeutGererProduction,)

    http_method_names = (
        "get",
        "post",
        "head",
        "options",
    )
