import hashlib

from django.core.files.storage import default_storage
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from apps.demandes.models import DemandeCarte
from apps.demandes.serializers import DemandeCarteSerializer
from apps.campagnes.models import Campagne
from apps.personnes.models import IdentifiantPersonne, Personne
from apps.personnes.serializers import PersonneSerializer
from apps.personnes.access import personnes_accessibles_par_agent
from .models import OperationSynchronisation
from .permissions import AgentCollectePermission
from .serializers import (
    OperationSynchronisationSerializer,
    PhotographieSynchronisationSerializer,
)


class OperationSynchronisationViewSet(viewsets.ModelViewSet):
    serializer_class = OperationSynchronisationSerializer
    permission_classes = (AgentCollectePermission,)
    http_method_names = ("get", "post", "head", "options")

    def get_queryset(self):
        return OperationSynchronisation.objects.filter(
            agent=self.request.user,
            campagne_id__in=Campagne.objects.filter(
                affectations__agent=self.request.user,
            ).values("pk"),
        )

    @action(detail=False, methods=("post",), url_path="batch")
    def batch(self, request):
        operations = (
            request.data
            if isinstance(request.data, list)
            else request.data.get("operations")
            if isinstance(request.data, dict)
            else None
        )
        if not isinstance(operations, list):
            raise ValidationError({
                "operations": "Fournissez une liste d'opérations.",
            })

        results = []
        for data in operations:
            if not isinstance(data, dict):
                results.append({
                    "accepte": False,
                    "erreur": "Chaque opération doit être un objet JSON.",
                })
                continue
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
                if self._contains_error_code(
                    erreur.get_codes(),
                    "campaign_not_assigned",
                ):
                    results.append({
                        "identifiant_operation": data.get("identifiant_operation"),
                        "accepte": False,
                        "code": "CAMPAGNE_NON_AUTORISEE",
                        "message": "Vous n'êtes pas affecté à cette campagne.",
                        "action_requise": "demander_une_affectation_administrative",
                    })
                    continue
                results.append({
                    "identifiant_operation": data.get("identifiant_operation"),
                    "accepte": False,
                    "erreur": erreur.detail,
                })
        return Response({"operations": results}, status=status.HTTP_200_OK)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except ValidationError as erreur:
            if self._contains_error_code(
                erreur.get_codes(),
                "campaign_not_assigned",
            ):
                return Response(
                    {
                        "code": "CAMPAGNE_NON_AUTORISEE",
                        "message": "Vous n'êtes pas affecté à cette campagne.",
                        "action_requise": "demander_une_affectation_administrative",
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
            raise

        serializer.save()
        headers = self.get_success_headers(serializer.data)
        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED,
            headers=headers,
        )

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
        with transaction.atomic():
            operation = get_object_or_404(
                self.get_queryset().select_for_update(of=("self",)),
                pk=pk,
            )
            self.check_object_permissions(request, operation)

            if operation.statut == OperationSynchronisation.Statut.TRAITEE:
                return Response(self.get_serializer(operation).data)
            if operation.statut == OperationSynchronisation.Statut.CONFLIT:
                return Response(
                    self._stored_conflict(operation),
                    status=status.HTTP_409_CONFLICT,
                )

            try:
                with transaction.atomic():
                    if operation.type_operation == OperationSynchronisation.TypeOperation.PERSONNE:
                        serializer = PersonneSerializer(
                            data=operation.donnees,
                            context={
                                "request": request,
                                "campagne": operation.campagne,
                            },
                        )
                        serializer.is_valid(raise_exception=True)
                        objet = self._find_existing_person(operation.donnees)
                        if (
                            objet is not None
                            and not personnes_accessibles_par_agent(
                                request.user,
                                operation.campagne,
                            ).filter(pk=objet.pk).exists()
                        ):
                            raise ValidationError(
                                {
                                    "personne": (
                                        "Une identité correspondante existe, mais "
                                        "elle n'est pas accessible dans cette campagne."
                                    ),
                                },
                                code="person_conflict",
                            )
                        if objet is None:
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
                        personne_id = donnees.get("personne")
                        if personne_id is not None and not isinstance(personne_id, bool):
                            try:
                                personne_id = int(personne_id)
                            except (TypeError, ValueError):
                                pass
                            else:
                                if not personnes_accessibles_par_agent(
                                    request.user,
                                    operation.campagne,
                                ).filter(pk=personne_id).exists():
                                    raise PermissionDenied(
                                        "Cette personne n'est pas accessible dans cette campagne."
                                    )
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
                codes = erreur.get_codes()
                if self._contains_error_code(codes, "required_photo_missing"):
                    message = (
                        "La photographie obligatoire doit être synchronisée avant la demande."
                    )
                    operation.erreur = message
                    operation.save(update_fields=("erreur",))
                    return Response(
                        self._conflict_payload(
                            operation,
                            "PHOTO_REQUISE",
                            message,
                            "synchroniser_photo_puis_reessayer",
                            reessayable=True,
                        ),
                        status=status.HTTP_409_CONFLICT,
                    )
                if self._contains_error_code(codes, "duplicate_request"):
                    details = self._existing_request_details(operation, request.user)
                    return self._persist_conflict(
                        operation,
                        "DEMANDE_EXISTANTE",
                        "Une demande correspondant à cette opération existe déjà.",
                        "consulter_la_demande_existante",
                        **details,
                    )
                if self._contains_error_code(codes, "person_conflict"):
                    return self._persist_conflict(
                        operation,
                        "PERSONNE_DOUBLON",
                        "Une identité correspondante existe, mais elle n'est pas accessible dans cette campagne.",
                        "demander_une_association_administrative",
                    )
                if self._contains_error_code(codes, "unauthorized_structure"):
                    return self._persist_conflict(
                        operation,
                        "STRUCTURE_NON_AUTORISEE",
                        "La structure sélectionnée n'est pas autorisée pour cette campagne.",
                        "choisir_une_structure_autorisee_et_creer_une_nouvelle_operation",
                    )
                if self._contains_error_code(codes, "campaign_snapshot_type_mismatch"):
                    return self._persist_conflict(
                        operation,
                        "FORMULAIRE_INCOMPATIBLE",
                        "Le type de carte ne correspond pas au formulaire figé de la campagne.",
                        "actualiser_le_snapshot_de_campagne",
                    )
                operation.statut = OperationSynchronisation.Statut.ECHEC
                operation.erreur = str(erreur.detail)
                operation.save(update_fields=("statut", "erreur"))
                return Response(erreur.detail, status=status.HTTP_400_BAD_REQUEST)
            except IntegrityError:
                return self._persist_conflict(
                    operation,
                    "CONFLIT_DONNEES",
                    "Un conflit de données empêche cette synchronisation.",
                    "conserver_les_donnees_locales_et_demander_une_resolution",
                )

        return Response(self.get_serializer(operation).data)

    @staticmethod
    def _contains_error_code(codes, expected):
        if isinstance(codes, dict):
            return any(
                OperationSynchronisationViewSet._contains_error_code(value, expected)
                for value in codes.values()
            )
        if isinstance(codes, (list, tuple)):
            return any(
                OperationSynchronisationViewSet._contains_error_code(value, expected)
                for value in codes
            )
        return codes == expected

    @staticmethod
    def _conflict_payload(
        operation,
        code,
        message,
        action_requise,
        **details,
    ):
        return {
            "code": code,
            "message": message,
            "id_operation": operation.pk,
            "identifiant_operation": str(operation.identifiant_operation),
            "campagne": operation.campagne_id,
            "action_requise": action_requise,
            **details,
        }

    def _persist_conflict(
        self,
        operation,
        code,
        message,
        action_requise,
        **details,
    ):
        payload = self._conflict_payload(
            operation,
            code,
            message,
            action_requise,
            **details,
        )
        operation.statut = OperationSynchronisation.Statut.CONFLIT
        operation.erreur = message
        operation.resultat_serveur = payload
        operation.save(update_fields=("statut", "erreur", "resultat_serveur"))
        return Response(payload, status=status.HTTP_409_CONFLICT)

    def _stored_conflict(self, operation):
        payload = operation.resultat_serveur
        if isinstance(payload, dict) and payload.get("code"):
            return payload
        return self._conflict_payload(
            operation,
            "CONFLIT_EXISTANT",
            operation.erreur or "Cette opération est en conflit.",
            "conserver_les_donnees_locales_et_demander_une_resolution",
        )

    @staticmethod
    def _existing_request_details(operation, utilisateur):
        donnees = operation.donnees
        personne_id = donnees.get("personne")
        if not personne_id or not personnes_accessibles_par_agent(
            utilisateur,
            operation.campagne,
        ).filter(pk=personne_id).exists():
            return {}
        demande = DemandeCarte.objects.filter(
            campagne=operation.campagne,
            personne_id=personne_id,
            motif=donnees.get("motif"),
        ).exclude(
            statut__in=(DemandeCarte.Statut.ANNULEE, DemandeCarte.Statut.REFUSEE),
        ).order_by("pk").first()
        if not demande:
            return {}
        return {
            "demande_existante": {
                "id": demande.pk,
                "reference": demande.reference,
            },
        }

    @action(
        detail=True,
        methods=("post",),
        url_path="photographie",
        parser_classes=(FormParser, MultiPartParser),
    )
    def photographie(self, request, pk=None):
        operation = self.get_object()
        if (
            operation.type_operation != OperationSynchronisation.TypeOperation.PERSONNE
            or operation.statut != OperationSynchronisation.Statut.TRAITEE
        ):
            raise PermissionDenied(
                "La photographie doit être liée à une opération PERSONNE traitée."
            )

        identifiant_personne = operation.resultat_serveur.get("id")
        if not identifiant_personne:
            raise PermissionDenied(
                "Cette opération ne référence aucune personne synchronisée."
            )

        serializer = PhotographieSynchronisationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fichier = serializer.validated_data["photographie"]
        image_format = fichier.image.format
        extension = ".jpg" if image_format == "JPEG" else ".png"

        empreinte = hashlib.sha256()
        for bloc in fichier.chunks():
            empreinte.update(bloc)
        empreinte_photographie = empreinte.hexdigest()
        fichier.seek(0)

        with transaction.atomic():
            operation = get_object_or_404(
                self.get_queryset().select_for_update(of=("self",)),
                pk=pk,
            )
            personne = get_object_or_404(
                Personne.objects.select_for_update(),
                pk=identifiant_personne,
            )

            if operation.empreinte_photographie:
                if operation.empreinte_photographie != empreinte_photographie:
                    return Response(
                        self._conflict_payload(
                            operation,
                            "PHOTO_UUID_REUTILISEE",
                            "Cet identifiant d'opération est déjà associé à une autre photographie.",
                            "conserver_la_photo_locale_et_demander_une_resolution",
                            empreinte_photographie_existante=operation.empreinte_photographie,
                            empreinte_photographie_recue=empreinte_photographie,
                        ),
                        status=status.HTTP_409_CONFLICT,
                    )
                return Response(
                    self._photographie_result(
                        operation,
                        personne,
                        empreinte_photographie,
                        idempotent=True,
                        fichier_reutilise=True,
                    )
                )

            chemin = (
                f"photos/personnes/{personne.pk}/"
                f"{empreinte_photographie}{extension}"
            )
            fichier_reutilise = default_storage.exists(chemin)
            if not fichier_reutilise:
                chemin = default_storage.save(chemin, fichier)

            personne.photographie.name = chemin
            personne.save(update_fields=("photographie",))
            operation.empreinte_photographie = empreinte_photographie
            operation.save(update_fields=("empreinte_photographie",))

        return Response(
            self._photographie_result(
                operation,
                personne,
                empreinte_photographie,
                idempotent=False,
                fichier_reutilise=fichier_reutilise,
            ),
            status=status.HTTP_200_OK,
        )

    @staticmethod
    def _photographie_result(
        operation,
        personne,
        empreinte,
        *,
        idempotent,
        fichier_reutilise,
    ):
        return {
            "identifiant_operation": str(operation.identifiant_operation),
            "personne": personne.pk,
            "photographie_synchronisee": True,
            "empreinte_sha256": empreinte,
            "idempotent": idempotent,
            "fichier_reutilise": fichier_reutilise,
        }
