from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import ElementProduction, LotProduction, Reimpression
from .serializers import (
    ElementProductionSerializer,
    LotProductionSerializer,
    ReimpressionSerializer,
)


class LotProductionViewSet(viewsets.ModelViewSet):
    queryset = LotProduction.objects.all()
    serializer_class = LotProductionSerializer
    permission_classes = (IsAuthenticated,)


class ElementProductionViewSet(viewsets.ModelViewSet):
    queryset = ElementProduction.objects.all()
    serializer_class = ElementProductionSerializer
    permission_classes = (IsAuthenticated,)


class ReimpressionViewSet(viewsets.ModelViewSet):
    queryset = Reimpression.objects.all()
    serializer_class = ReimpressionSerializer
    permission_classes = (IsAuthenticated,)
