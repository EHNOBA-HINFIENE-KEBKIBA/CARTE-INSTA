
from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.permissions import BasePermission, IsAuthenticated

from apps.accounts.models import User
from apps.structures.utils import structure_et_descendants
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

        if request.user.role == User.Role.AGENT and request.method in ("POST", "PATCH"):
            return True

        return request.user.role in (
            User.Role.SUPER_ADMIN,
            User.Role.ADMIN,
        )

    def has_object_permission(self, request, view, obj):
        if request.user.role in (User.Role.SUPER_ADMIN, User.Role.ADMIN):
            return True
        return (
            request.user.role == User.Role.AGENT
            and request.method == "PATCH"
            and obj.agent_responsable_id == request.user.pk
            and obj.statut == DemandeCarte.Statut.A_CORRIGER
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
        campagne = self.request.query_params.get("campagne", "").strip()
        type_carte = self.request.query_params.get("type_carte", "").strip()
        structure = self.request.query_params.get("structure", "").strip()
        for field, value in (
            ("campagne", campagne),
            ("type_carte", type_carte),
            ("structure", structure),
        ):
            if value and (not value.isdigit() or int(value) < 1):
                raise ValidationError({field: "Un identifiant positif est attendu."})
        if statut and statut not in DemandeCarte.Statut.values:
            raise ValidationError({"statut": "Statut de recensement invalide."})

        if recherche:
            queryset = queryset.filter(
                Q(reference__icontains=recherche)
                | Q(personne__nom__icontains=recherche)
                | Q(personne__prenoms__icontains=recherche)
            )

        if statut:
            queryset = queryset.filter(statut=statut)
        if campagne:
            queryset = queryset.filter(campagne_id=campagne)
        if type_carte:
            queryset = queryset.filter(type_carte_id=type_carte)
        if structure:
            queryset = queryset.filter(
                personne__appartenances__structure_id__in=structure_et_descendants(
                    int(structure)
                )
            )

        return queryset.distinct()

    @action(detail=True, methods=("get",), url_path="historique")
    def historique(self, request, pk=None):
        demande = self.get_object()
        historique = [{
            "type": "RECENSEMENT",
            "action": "Dossier créé",
            "details": demande.reference,
            "date": demande.cree_le,
            "acteur": demande.agent_responsable.email if demande.agent_responsable else "",
        }]
        from apps.validation.models import (
            CorrectionDemande,
            EnregistrementValidation,
            ValidationFinale,
        )

        historique.extend({
            "type": "CONTROLE",
            "action": item.get_decision_display(),
            "details": item.commentaire,
            "date": item.cree_le,
            "acteur": item.controleur.email,
        } for item in EnregistrementValidation.objects.filter(
            demande=demande
        ).select_related("controleur"))
        historique.extend({
            "type": "CORRECTION",
            "action": "Correction résolue" if item.resolue else "Correction demandée",
            "details": item.description,
            "date": item.resolue_le or item.cree_le,
            "acteur": item.auteur.email,
        } for item in CorrectionDemande.objects.filter(
            demande=demande
        ).select_related("auteur"))
        historique.extend({
            "type": "VALIDATION",
            "action": item.get_decision_display(),
            "details": item.commentaire,
            "date": item.cree_le,
            "acteur": item.responsable.email,
        } for item in ValidationFinale.objects.filter(
            demande=demande
        ).select_related("responsable"))
        historique.sort(key=lambda item: item["date"], reverse=True)
        return Response(historique, status=status.HTTP_200_OK)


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

    def perform_create(self, serializer):
        demande = serializer.validated_data["demande"]
        if not demandes_accessibles_par(self.request.user).filter(pk=demande.pk).exists():
            raise PermissionDenied("Vous ne pouvez pas joindre un fichier à ce dossier.")
        serializer.save()
