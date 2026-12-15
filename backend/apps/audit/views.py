from rest_framework import viewsets

from .models import JournalActivite
from .permissions import PeutConsulterJournal
from .serializers import JournalActiviteSerializer


class JournalActiviteViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = JournalActivite.objects.select_related("utilisateur")
    serializer_class = JournalActiviteSerializer
    permission_classes = (PeutConsulterJournal,)
