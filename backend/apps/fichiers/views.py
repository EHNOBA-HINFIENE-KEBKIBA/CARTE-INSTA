import mimetypes

from django.http import FileResponse
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated

from .models import FichierLie
from .serializers import FichierLieSerializer


class FichierLieViewSet(viewsets.ModelViewSet):
    serializer_class = FichierLieSerializer
    permission_classes = (IsAuthenticated,)
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        queryset = FichierLie.objects.select_related(
            "personne", "demande", "ajoute_par"
        )
        personne_id = self.request.query_params.get("personne")
        demande_id = self.request.query_params.get("demande")
        if personne_id:
            queryset = queryset.filter(personne_id=personne_id)
        if demande_id:
            queryset = queryset.filter(demande_id=demande_id)
        return queryset

    @action(detail=True, methods=("get",), url_path="telecharger")
    def telecharger(self, request, pk=None):
        fichier_lie = self.get_object()
        nom = fichier_lie.fichier.name.rsplit("/", 1)[-1]
        content_type = mimetypes.guess_type(nom)[0] or "application/octet-stream"
        reponse = FileResponse(
            fichier_lie.fichier.open("rb"),
            as_attachment=True,
            filename=nom,
            content_type=content_type,
        )
        reponse["X-Content-Type-Options"] = "nosniff"
        return reponse
