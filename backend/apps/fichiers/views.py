import mimetypes

from django.db.models import Q
from django.http import FileResponse
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission, IsAuthenticated, SAFE_METHODS

from apps.accounts.models import User
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from .models import FichierLie
from .serializers import FichierLieSerializer


class FichierLiePermission(BasePermission):
    def has_permission(self, request, view):
        utilisateur = request.user
        if not utilisateur or not utilisateur.is_authenticated:
            return False
        if utilisateur.role != User.Role.AGENT:
            return True
        return (
            utilisateur.is_active
            and utilisateur.account_status == User.AccountStatus.ACTIVE
            and request.method in SAFE_METHODS
        )


class FichierLieViewSet(viewsets.ModelViewSet):
    serializer_class = FichierLieSerializer
    permission_classes = (IsAuthenticated, FichierLiePermission)
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        queryset = FichierLie.objects.select_related(
            "personne", "demande", "ajoute_par"
        ).order_by("pk")
        if self.request.user.role == User.Role.AGENT:
            personnes_agent = Personne.objects.filter(
                Q(demandes_cartes__campagne__affectations__agent=self.request.user)
                | Q(
                    historique__utilisateur=self.request.user,
                    historique__action="CREATION",
                )
            )
            demandes_agent = DemandeCarte.objects.filter(
                campagne__affectations__agent=self.request.user,
            )
            queryset = queryset.filter(
                Q(personne__in=personnes_agent)
                | Q(demande__in=demandes_agent)
            ).distinct()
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
