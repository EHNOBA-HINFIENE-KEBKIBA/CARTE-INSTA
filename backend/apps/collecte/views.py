from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.demandes.models import DemandeCarte
from apps.demandes.serializers import DemandeCarteSerializer
from apps.personnes.models import IdentifiantPersonne, Personne
from apps.personnes.serializers import PersonneSerializer
from .models import OperationSynchronisation
from .serializers import OperationSynchronisationSerializer


class OperationSynchronisationViewSet(viewsets.ModelViewSet):
    serializer_class = OperationSynchronisationSerializer
    permission_classes = (IsAuthenticated,)
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        return OperationSynchronisation.objects.filter(agent=self.request.user)

    @action(detail=False, methods=("post",), url_path="batch")
    def batch(self, request):
        operations = request.data if isinstance(request.data, list) else request.data.get("operations")
        if not isinstance(operations, list):
            raise ValidationError({
                "operations": "Fournissez une liste d'opérations.",
            })

        results = []
        for data in operations:
            serializer = self.get_serializer(
                data=data,
                context={"request": request},
            )
            try:
                serializer.is_valid(raise_exception=True)
                operation = serializer.save()
                results.append({
                    "identifiant_operation": str(operation.identifiant_operation),
                    "statut": operation.statut,
                    "id": operation.pk,
                    "accepte": True,
                })
            except ValidationError as erreur:
                results.append({
                    "identifiant_operation": data.get("identifiant_operation"),
                    "accepte": False,
                    "erreur": erreur.detail,
                })
        return Response({"operations": results}, status=status.HTTP_200_OK)

    @staticmethod
    def _find_existing_person(donnees):
        identifiants = donnees.get("identifiants", [])
        for identifiant in identifiants:
            valeur = identifiant.get("valeur")
            type_identifiant = identifiant.get("type_identifiant")
            if valeur and type_identifiant:
                person = IdentifiantPersonne.objects.filter(
                    type_identifiant=type_identifiant,
                    valeur__iexact=valeur,
                ).select_related("personne").first()
                if person:
                    return person.personne

        nom = donnees.get("nom")
        prenoms = donnees.get("prenoms")
        date_naissance = donnees.get("date_naissance")
        telephone = donnees.get("telephone")
        if nom and prenoms and date_naissance:
            person = Personne.objects.filter(
                nom__iexact=nom,
                prenoms__iexact=prenoms,
                date_naissance=date_naissance,
            ).first()
            if person:
                return person
        if nom and prenoms and telephone:
            person = Personne.objects.filter(
                nom__iexact=nom,
                prenoms__iexact=prenoms,
                telephone__iexact=telephone,
            ).first()
            if person:
                return person
        return None

    @action(detail=True, methods=("post",), url_path="traiter")
    def traiter(self, request, pk=None):
        operation = self.get_object()
        if operation.statut == OperationSynchronisation.Statut.TRAITEE:
            return Response(self.get_serializer(operation).data)

        try:
            with transaction.atomic():
                if operation.type_operation == OperationSynchronisation.TypeOperation.PERSONNE:
                    objet = self._find_existing_person(operation.donnees)
                    if objet is None:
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
                    objet.source_collecte = DemandeCarte.SourceCollecte.MOBILE
                    objet.save(update_fields=("source_collecte",))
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
