
from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import BasePermission, IsAuthenticated

from apps.accounts.models import User
from .models import DemandeCarte, DocumentDemande
from .serializers import DemandeCarteSerializer, DocumentDemandeSerializer


class DemandeCartePermission(BasePermission):
    """
    Définit les droits d'accès aux demandes de cartes.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.method in ("GET", "HEAD", "OPTIONS"):
            return request.user.role in (
                User.Role.SUPER_ADMIN,
                User.Role.ADMIN,
                User.Role.AGENT,
                User.Role.CONTROLEUR,
                User.Role.RESPONSABLE_VALIDATION,
            )

        return request.user.role in (
            User.Role.SUPER_ADMIN,
            User.Role.ADMIN,
        )


def demandes_accessibles_par(user):
    """
    Retourne uniquement les demandes accessibles selon le rôle.
    """

    queryset = DemandeCarte.objects.select_related(
        "personne",
        "type_carte",
        "campagne",
        "agent_responsable",
    )

    if user.role in (
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
    ):
        return queryset

    if user.role == User.Role.AGENT:
        return queryset.filter(
            campagne__affectations__agent=user
        ).distinct()

    if user.role == User.Role.CONTROLEUR:
        return queryset.filter(
            statut=DemandeCarte.Statut.EN_ATTENTE_CONTROLE
        )

    if user.role == User.Role.RESPONSABLE_VALIDATION:
        return queryset.filter(
            statut__in=(
                DemandeCarte.Statut.CONTROLEE,
                DemandeCarte.Statut.EN_ATTENTE_VALIDATION,
            )
        )

    return queryset.none()


class DemandeCarteViewSet(viewsets.ModelViewSet):
    serializer_class = DemandeCarteSerializer
    permission_classes = (
        IsAuthenticated,
        DemandeCartePermission,
    )

    def get_queryset(self):
        queryset = demandes_accessibles_par(self.request.user)

        recherche = self.request.query_params.get(
            "recherche", ""
        ).strip()

        statut = self.request.query_params.get(
            "statut", ""
        ).strip()

        if recherche:
            queryset = queryset.filter(
                Q(reference__icontains=recherche)
                | Q(personne__nom__icontains=recherche)
                | Q(personne__prenoms__icontains=recherche)
            )

        if statut:
            queryset = queryset.filter(statut=statut)

        return queryset.distinct()


class DocumentDemandeViewSet(viewsets.ModelViewSet):
    serializer_class = DocumentDemandeSerializer
    permission_classes = (
        IsAuthenticated,
        DemandeCartePermission,
    )

    def get_queryset(self):
        demandes = demandes_accessibles_par(self.request.user)

        return DocumentDemande.objects.select_related(
            "demande",
            "demande__personne",
            "demande__campagne",
        ).filter(
            demande__in=demandes
        ).distinct()
