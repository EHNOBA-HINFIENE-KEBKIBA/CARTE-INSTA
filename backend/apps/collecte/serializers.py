from pathlib import Path

from rest_framework import serializers

from apps.accounts.models import User
from apps.campagnes.models import AffectationCampagne, Campagne
from .models import OperationSynchronisation


class OperationSynchronisationSerializer(serializers.ModelSerializer):
    identifiant_operation = serializers.UUIDField(required=True)

    class Meta:
        model = OperationSynchronisation
        extra_kwargs = {
            "identifiant_operation": {"validators": []},
        }
        fields = (
            "id",
            "identifiant_operation",
            "campagne",
            "type_operation",
            "donnees",
            "empreinte_photographie",
            "statut",
            "resultat_serveur",
            "erreur",
            "recue_le",
            "traitee_le",
        )
        read_only_fields = (
            "id",
            "statut",
            "empreinte_photographie",
            "resultat_serveur",
            "erreur",
            "recue_le",
            "traitee_le",
        )

    def validate(self, valeurs):
        utilisateur = self.context["request"].user
        if (
            utilisateur.role != User.Role.AGENT
            or not utilisateur.is_active
            or utilisateur.account_status != User.AccountStatus.ACTIVE
        ):
            raise serializers.ValidationError({
                "detail": "Seuls les agents actifs peuvent synchroniser des opérations.",
            })
        campagne = valeurs.get("campagne")
        if (
            campagne
            and not AffectationCampagne.objects.filter(
                campagne=campagne,
                agent=utilisateur,
            ).exists()
        ):
            raise serializers.ValidationError(
                {"campagne": "Vous n'êtes pas affecté à cette campagne."},
                code="campaign_not_assigned",
            )
        donnees = valeurs.get("donnees")
        if not isinstance(donnees, dict):
            raise serializers.ValidationError({
                "donnees": "Les données de synchronisation doivent être un objet JSON.",
            })
        identifiant = valeurs.get("identifiant_operation")
        ancienne = (
            OperationSynchronisation.objects.filter(
                identifiant_operation=identifiant,
            ).first()
            if identifiant
            else None
        )
        if ancienne:
            if (
                ancienne.agent_id != utilisateur.pk
                or ancienne.donnees != donnees
                or ancienne.campagne_id != campagne.pk
                or ancienne.type_operation != valeurs.get("type_operation")
            ):
                raise serializers.ValidationError({
                    "identifiant_operation": "Cet identifiant a déjà été utilisé pour une autre opération.",
                })
        elif campagne and campagne.statut not in {
            Campagne.Statut.PLANIFIEE,
            Campagne.Statut.ACTIVE,
        }:
            raise serializers.ValidationError({
                "campagne": "La campagne n'accepte pas de nouvelles opérations.",
            })
        return valeurs

    def create(self, validated_data):
        utilisateur = self.context["request"].user
        operation, creee = OperationSynchronisation.objects.get_or_create(
            identifiant_operation=validated_data["identifiant_operation"],
            defaults={
                "agent": utilisateur,
                **validated_data,
            },
        )
        if not creee:
            if (
                operation.agent_id != utilisateur.pk
                or operation.donnees != validated_data["donnees"]
                or operation.campagne_id != validated_data["campagne"].pk
                or operation.type_operation != validated_data["type_operation"]
            ):
                raise serializers.ValidationError({
                    "identifiant_operation": "Cet identifiant a déjà été utilisé pour une autre opération.",
                })
        return operation


class PhotographieSynchronisationSerializer(serializers.Serializer):
    photographie = serializers.ImageField()

    def validate_photographie(self, photographie):
        if photographie.size > 5 * 1024 * 1024:
            raise serializers.ValidationError(
                "La photographie ne peut pas dépasser 5 Mo."
            )

        extension = Path(photographie.name).suffix.lower()
        if extension not in {".jpg", ".jpeg", ".png"}:
            raise serializers.ValidationError(
                "Formats de photographie autorisés : JPEG ou PNG."
            )

        image = getattr(photographie, "image", None)
        if getattr(image, "format", None) not in {"JPEG", "PNG"}:
            raise serializers.ValidationError(
                "Le contenu du fichier doit être une image JPEG ou PNG valide."
            )
        return photographie
