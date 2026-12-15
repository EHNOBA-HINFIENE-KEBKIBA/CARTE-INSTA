from rest_framework import viewsets

from .models import ParametreSysteme
from .permissions import PeutGererParametres
from .serializers import ParametreSystemeSerializer


class ParametreSystemeViewSet(viewsets.ModelViewSet):
    queryset = ParametreSysteme.objects.select_related("modifie_par")
    serializer_class = ParametreSystemeSerializer
    permission_classes = (PeutGererParametres,)
