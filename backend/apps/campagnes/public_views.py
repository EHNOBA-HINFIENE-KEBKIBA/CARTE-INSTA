from datetime import date, timedelta

from django.db import IntegrityError, models, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.demandes.models import (
    DemandeCarte,
    DocumentDemande,
    SoumissionPublique,
)
from apps.demandes.serializers import DemandeCarteSerializer
from apps.personnes.models import IdentifiantPersonne, Personne
from apps.structures.models import Appartenance, Structure
from apps.types_cartes.models import ChampCarte
from apps.types_cartes.serializers import ChampCarteSerializer

from .models import Campagne
from .public_serializers import PublicSubmissionSerializer


class DuplicatePublicSubmission(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Une demande a déjà été reçue pour cette campagne."
    default_code = "duplicate_submission"


def campagne_publique(jeton):
    today = timezone.localdate()
    return get_object_or_404(
        Campagne.objects.select_related("type_carte").prefetch_related(
            "type_carte__champs"
        ),
        jeton_public=jeton,
        statut=Campagne.Statut.ACTIVE,
        collecte_publique_active=True,
        date_debut__lte=today,
        date_fin__gte=today,
    )


class FormulairePublicCampagneView(APIView):
    permission_classes = (AllowAny,)
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    @staticmethod
    def _structures_pour_campagne(campagne):
        queryset = Structure.objects.filter(active=True).filter(
            models.Q(type_carte=campagne.type_carte)
            | models.Q(type_carte__isnull=True)
        )
        autorises = list(
            campagne.elements_structure_autorises.values_list("structure_id", flat=True)
        )
        if not autorises:
            return queryset

        all_structures = list(queryset.values("id", "structure_parente"))
        autorises = set(autorises)
        changed = True
        while changed:
            changed = False
            for structure in all_structures:
                if (
                    structure["structure_parente"] in autorises
                    and structure["id"] not in autorises
                ):
                    autorises.add(structure["id"])
                    changed = True
        return queryset.filter(pk__in=autorises)

    def get(self, request, jeton):
        campagne = campagne_publique(jeton)
        snapshot = campagne.formulaire_snapshot
        card_type = snapshot.get("type_carte") or {
            "id": campagne.type_carte_id,
            "nom": campagne.type_carte.nom,
            "code": campagne.type_carte.code,
            "photographie_obligatoire": campagne.type_carte.photographie_obligatoire,
            "documents_obligatoires": campagne.type_carte.documents_obligatoires,
        }
        fields = snapshot["champs"] if "champs" in snapshot else ChampCarteSerializer(
            campagne.type_carte.champs.filter(actif=True),
            many=True,
        ).data
        structures = self._structures_pour_campagne(campagne).values(
            "id", "nom", "code", "type_structure", "structure_parente"
        )
        return Response({
            "reference": campagne.reference,
            "nom": campagne.nom,
            "description": campagne.description,
            "instructions": campagne.instructions,
            "date_fin": campagne.date_fin,
            "annee_academique": campagne.annee_academique,
            "formulaire_version": campagne.formulaire_version,
            "type_carte": {
                **card_type,
                "champs": fields,
            },
            "structures": list(structures),
        })

    @staticmethod
    def _validate_snapshot_fields(campagne, values):
        snapshot_fields = campagne.formulaire_snapshot.get("champs")
        if not isinstance(snapshot_fields, list):
            snapshot_fields = list(
                campagne.type_carte.champs.filter(actif=True).values(
                    "code",
                    "libelle",
                    "type_champ",
                    "type_structure",
                    "obligatoire",
                    "options",
                )
            )

        informations = values["informations_specifiques"]
        if not isinstance(informations, dict):
            raise ValidationError({
                "informations_specifiques": "Fournissez un objet de champs.",
            })

        configured_codes = {field["code"] for field in snapshot_fields}
        unknown = set(informations) - configured_codes
        if unknown:
            raise ValidationError({
                "informations_specifiques": "Un champ envoyé n'existe pas dans la version du formulaire.",
            })

        errors = {}
        available_structure_types = dict(
            FormulairePublicCampagneView._structures_pour_campagne(campagne)
            .values_list("pk", "type_structure")
        )
        for field in snapshot_fields:
            code = field["code"]
            value = informations.get(code)
            if field.get("obligatoire") and value in (None, "", []):
                errors[code] = f"{field.get('libelle', code)} est obligatoire."
                continue
            if value in (None, ""):
                continue

            field_type = field["type_champ"]
            if field_type in ("LISTE", "CHOIX_UNIQUE") and value not in field.get("options", []):
                errors[code] = "Choisissez une option valide."
            elif field_type == "CHOIX_MULTIPLE":
                if not isinstance(value, list) or any(
                    option not in field.get("options", []) for option in value
                ):
                    errors[code] = "Choisissez uniquement des options valides."
            elif field_type in ("NOMBRE", "NOMBRE_DECIMAL"):
                if isinstance(value, bool):
                    errors[code] = "Saisissez une valeur numérique."
            elif field_type == "DATE":
                try:
                    date.fromisoformat(str(value))
                except (TypeError, ValueError):
                    errors[code] = "Saisissez une date au format AAAA-MM-JJ."
            elif field_type == ChampCarte.TypeChamp.STRUCTURE:
                try:
                    structure_id = int(value)
                except (TypeError, ValueError):
                    errors[code] = "Sélectionnez une structure configurée."
                else:
                    if (
                        isinstance(value, bool)
                        or structure_id not in available_structure_types
                    ):
                        errors[code] = "Sélectionnez une structure configurée pour cette campagne."
                    elif (
                        field.get("type_structure")
                        and available_structure_types[structure_id] != field["type_structure"]
                    ):
                        errors[code] = "Sélectionnez une structure du type attendu."

        if errors:
            raise ValidationError({
                "informations_specifiques": errors,
            })

    def post(self, request, jeton):
        campagne = campagne_publique(jeton)
        card_type = campagne.formulaire_snapshot.get("type_carte", {})
        serializer = PublicSubmissionSerializer(
            data=request.data,
            context={
                "photographie_obligatoire": card_type.get(
                    "photographie_obligatoire",
                    campagne.type_carte.photographie_obligatoire,
                ),
                "documents_obligatoires": card_type.get(
                    "documents_obligatoires",
                    campagne.type_carte.documents_obligatoires,
                ),
            },
        )
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        self._validate_snapshot_fields(campagne, values)
        academic_structures = self._academic_structures(
            campagne,
            values["informations_specifiques"],
        )
        idempotency_key = values["cle_idempotence"]
        identity = values.get("matricule")
        if identity:
            identity_key = f"matricule:{identity.casefold()}"
        else:
            identity_key = (
                f"email-date:{values['email'].casefold()}|{values['date_naissance'].isoformat()}"
            )
        identity_fingerprint = SoumissionPublique.empreinte_pour_identifiant(identity_key)

        existing = SoumissionPublique.objects.filter(
            campagne=campagne,
            cle_idempotence=idempotency_key,
        ).select_related("demande").first()
        if existing:
            return Response(
                {"reference": existing.demande.reference, "rejouee": True},
                status=status.HTTP_200_OK,
            )
        if SoumissionPublique.objects.filter(
            campagne=campagne,
            empreinte_identite=identity_fingerprint,
        ).exists():
            return Response(
                {"detail": "Une demande a déjà été reçue pour cette campagne."},
                status=status.HTTP_409_CONFLICT,
            )

        try:
            with transaction.atomic():
                person = self._find_or_create_person(values)
                person = Personne.objects.select_for_update().get(pk=person.pk)
                if DemandeCarte.objects.filter(
                    campagne=campagne,
                    personne=person,
                ).exists():
                    raise DuplicatePublicSubmission()

                reservation = SoumissionPublique.objects.create(
                    campagne=campagne,
                    cle_idempotence=idempotency_key,
                    empreinte_identite=identity_fingerprint,
                )
                request_serializer = DemandeCarteSerializer(
                    data={
                        "personne": person.pk,
                        "type_carte": campagne.type_carte_id,
                        "campagne": campagne.pk,
                        "origine": DemandeCarte.Origine.CAMPAGNE,
                        "motif": DemandeCarte.Motif.PREMIERE_DELIVRANCE,
                        "statut": DemandeCarte.Statut.SOUMISE,
                        "informations_specifiques": values["informations_specifiques"],
                    },
                    context={"request": request},
                )
                request_serializer.is_valid(raise_exception=True)
                demande = request_serializer.save()
                demande.source_collecte = DemandeCarte.SourceCollecte.WEB_PUBLIC
                demande.save(update_fields=("source_collecte",))
                self._synchronize_academic_affiliations(
                    person,
                    campagne,
                    academic_structures,
                )
                reservation.demande = demande
                reservation.save(update_fields=("demande",))

                for document in values.get("documents", []):
                    DocumentDemande.objects.create(
                        demande=demande,
                        fichier=document,
                        libelle=document.name[:150],
                    )
        except IntegrityError:
            existing = SoumissionPublique.objects.filter(
                campagne=campagne,
                cle_idempotence=idempotency_key,
            ).select_related("demande").first()
            if existing:
                return Response(
                    {"reference": existing.demande.reference, "rejouee": True},
                    status=status.HTTP_200_OK,
                )
            return Response(
                {"detail": "Une demande a déjà été reçue pour cette campagne."},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(
            {
                "reference": demande.reference,
                "message": "Votre demande a bien été transmise.",
                "rejouee": False,
            },
            status=status.HTTP_201_CREATED,
        )

    @staticmethod
    def _find_or_create_person(values):
        matricule = values.get("matricule")
        person = None
        if matricule:
            identifiant = IdentifiantPersonne.objects.filter(
                type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
                valeur__iexact=matricule,
            ).select_related("personne").first()
            if identifiant:
                person = identifiant.personne
        if person is None:
            nom = values["nom"]
            prenoms = values["prenoms"]
            date_naissance = values.get("date_naissance")
            telephone = values.get("telephone")
            email = values.get("email")

            correspondances = Personne.objects.filter(
                nom__iexact=nom,
                prenoms__iexact=prenoms,
            )
            if date_naissance:
                person = correspondances.filter(
                    date_naissance=date_naissance,
                ).first()
            if person is None and telephone:
                person = correspondances.filter(
                    telephone__iexact=telephone,
                ).first()
            if person is None and email:
                person = correspondances.filter(
                    email__iexact=email,
                ).first()

        if person:
            fields = (
                "nom",
                "prenoms",
                "sexe",
                "date_naissance",
                "lieu_naissance",
                "nationalite",
                "ville_residence",
                "telephone",
                "email",
                "photographie",
            )
            changed_fields = []
            for field in fields:
                value = values.get(field)
                if value not in (None, "") and getattr(person, field) != value:
                    setattr(person, field, value)
                    changed_fields.append(field)
            if changed_fields:
                person.save(update_fields=changed_fields)
            if matricule and not IdentifiantPersonne.objects.filter(
                personne=person,
                type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
                valeur__iexact=matricule,
            ).exists():
                IdentifiantPersonne.objects.create(
                    personne=person,
                    type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
                    valeur=matricule,
                )
            return person

        person = Personne.objects.create(
            nom=values["nom"],
            prenoms=values["prenoms"],
            sexe=values.get("sexe", ""),
            date_naissance=values.get("date_naissance"),
            lieu_naissance=values.get("lieu_naissance", ""),
            nationalite=values.get("nationalite", ""),
            ville_residence=values.get("ville_residence", ""),
            telephone=values.get("telephone", ""),
            email=values.get("email", ""),
            photographie=values.get("photographie"),
        )
        if matricule:
            IdentifiantPersonne.objects.create(
                personne=person,
                type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
                valeur=matricule,
            )
        return person

    @staticmethod
    def _academic_structures(campagne, informations):
        snapshot_fields = campagne.formulaire_snapshot.get("champs", [])
        if not isinstance(snapshot_fields, list) or not snapshot_fields:
            snapshot_fields = list(
                campagne.type_carte.champs.filter(actif=True).values(
                    "code",
                    "type_champ",
                )
            )

        selected_ids = set()
        for field in snapshot_fields:
            if field.get("type_champ") != ChampCarte.TypeChamp.STRUCTURE:
                continue
            value = informations.get(field.get("code"))
            if value in (None, "") or isinstance(value, bool):
                continue
            try:
                selected_ids.add(int(value))
            except (TypeError, ValueError):
                continue

        academic_types = {
            Structure.Type.DEPARTEMENT,
            Structure.Type.FILIERE,
            Structure.Type.NIVEAU,
        }
        selected_structures = [
            structure
            for structure in Structure.objects.filter(
                pk__in=selected_ids,
                active=True,
            ).select_related("structure_parente__structure_parente")
            if structure.type_structure in academic_types
        ]
        if not selected_structures:
            return []

        expected_parent = {
            Structure.Type.NIVEAU: Structure.Type.FILIERE,
            Structure.Type.FILIERE: Structure.Type.DEPARTEMENT,
        }
        deepest = max(
            selected_structures,
            key=lambda structure: {
                Structure.Type.DEPARTEMENT: 1,
                Structure.Type.FILIERE: 2,
                Structure.Type.NIVEAU: 3,
            }[structure.type_structure],
        )
        hierarchy = [deepest]
        visited = {deepest.pk}
        current = deepest
        while current.type_structure in expected_parent:
            parent = current.structure_parente
            if (
                parent is None
                or parent.type_structure != expected_parent[current.type_structure]
                or parent.pk in visited
            ):
                raise ValidationError({
                    "informations_specifiques": (
                        "La hiérarchie académique sélectionnée est incomplète ou invalide."
                    ),
                })
            hierarchy.insert(0, parent)
            visited.add(parent.pk)
            current = parent

        hierarchy_ids = {structure.pk for structure in hierarchy}
        if any(
            structure.pk not in hierarchy_ids
            for structure in selected_structures
        ):
            raise ValidationError({
                "informations_specifiques": (
                    "Le département, la filière et le niveau doivent appartenir "
                    "à la même hiérarchie."
                ),
            })
        return hierarchy

    @staticmethod
    def _synchronize_academic_affiliations(person, campagne, hierarchy):
        if not hierarchy:
            return

        academic_types = (
            Structure.Type.DEPARTEMENT,
            Structure.Type.FILIERE,
            Structure.Type.NIVEAU,
        )
        hierarchy_ids = {structure.pk for structure in hierarchy}
        existing_ids = set()
        memberships = Appartenance.objects.filter(
            personne=person,
            active=True,
            structure__type_structure__in=academic_types,
        ).select_for_update()

        for membership in memberships:
            if membership.structure_id in hierarchy_ids:
                existing_ids.add(membership.structure_id)
                continue
            membership.active = False
            membership.date_fin = max(
                membership.date_debut,
                campagne.date_debut - timedelta(days=1),
            )
            membership.save(update_fields=("active", "date_fin"))

        for structure in hierarchy:
            if structure.pk not in existing_ids:
                Appartenance.objects.create(
                    personne=person,
                    structure=structure,
                    date_debut=campagne.date_debut,
                )
