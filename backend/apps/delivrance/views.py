
from rest_framework import viewsets

from .models import Delivrance
from .permissions import PeutGererDelivrance
from .serializers import DelivranceSerializer


class DelivranceViewSet(viewsets.ModelViewSet):
    queryset = Delivrance.objects.select_related(
        "attribution",
        "attribution__personne",
        "attribution__type_carte",
        "agent",
    )

    serializer_class = DelivranceSerializer
    permission_classes = (PeutGererDelivrance,)

    http_method_names = (
        "get",
        "post",
        "head",
        "options",
    )

    def get_queryset(self):
        queryset = super().get_queryset()

        if self.request.user.role == "AGENT_DELIVRANCE":
            queryset = queryset.filter(
                agent=self.request.user
            )

        return queryset
