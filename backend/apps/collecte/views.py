from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.demandes.models import DemandeCarte
from apps.demandes.serializers import DemandeCarteSerializer
from apps.personnes.serializers import PersonneSerializer
from .models import OperationSynchronisation
from .serializers import OperationSynchronisationSerializer


class OperationSynchronisationViewSet(viewsets.ModelViewSet):
    serializer_class = OperationSynchronisationSerializer
    permission_classes = (IsAuthenticated,)
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        return OperationSynchronisation.objects.filter(agent=self.request.user)

    @action(detail=True, methods=("post",), url_path="traiter")
    def traiter(self, request, pk=None):
        operation = self.get_object()
        if operation.statut == OperationSynchronisation.Statut.TRAITEE:
            return Response(self.get_serializer(operation).data)

        try:
            with transaction.atomic():
                if operation.type_operation == OperationSynchronisation.TypeOperation.PERSONNE:
                    serializer = PersonneSerializer(
                        data=operation.donnees,
                        context={"request": request},
                    )
                    serializer.is_valid(raise_exception=True)
                    objet = serializer.save()
                    resultat = {
                        "type": "PERSONNE",
                        "identifiant": objet.identifiant_interne,
                        "id": objet.pk,
                    }
                else:
                    donnees = {
                        **operation.donnees,
                        "campagne": operation.campagne_id,
                        "statut": DemandeCarte.Statut.EN_ATTENTE_CONTROLE,
                    }
                    serializer = DemandeCarteSerializer(
                        data=donnees,
                        context={"request": request},
                    )
                    serializer.is_valid(raise_exception=True)
                    objet = serializer.save()
                    resultat = {
                        "type": "DEMANDE",
                        "reference": objet.reference,
                        "id": objet.pk,
                    }

                operation.statut = OperationSynchronisation.Statut.TRAITEE
                operation.resultat_serveur = resultat
                operation.erreur = ""
                operation.traitee_le = timezone.now()
                operation.save(
                    update_fields=(
                        "statut",
                        "resultat_serveur",
                        "erreur",
                        "traitee_le",
                    )
                )
        except ValidationError as erreur:
            operation.statut = OperationSynchronisation.Statut.ECHEC
            operation.erreur = str(erreur.detail)
            operation.save(update_fields=("statut", "erreur"))
            return Response(erreur.detail, status=status.HTTP_400_BAD_REQUEST)
        except IntegrityError as erreur:
            operation.statut = OperationSynchronisation.Statut.CONFLIT
            operation.erreur = "Conflit de données pendant la synchronisation."
            operation.save(update_fields=("statut", "erreur"))
            return Response(
                {"detail": operation.erreur},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(self.get_serializer(operation).data)
