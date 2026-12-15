from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import Delivrance
from .serializers import DelivranceSerializer


class DelivranceViewSet(viewsets.ModelViewSet):
    queryset = Delivrance.objects.all()
    serializer_class = DelivranceSerializer
    permission_classes = (IsAuthenticated,)
