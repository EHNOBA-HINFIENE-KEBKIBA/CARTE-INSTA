from rest_framework import serializers

from apps.accounts.models import User
from apps.campagnes.models import AffectationCampagne, Campagne
from .models import OperationSynchronisation


class OperationSynchronisationSerializer(serializers.ModelSerializer):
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
            "statut",
            "resultat_serveur",
            "erreur",
            "recue_le",
            "traitee_le",
        )
        read_only_fields = (
            "id",
            "statut",
            "resultat_serveur",
            "erreur",
            "recue_le",
            "traitee_le",
        )

    def validate(self, valeurs):
        utilisateur = self.context["request"].user
        campagne = valeurs.get("campagne")
        if campagne and campagne.statut not in {
            Campagne.Statut.PLANIFIEE,
            Campagne.Statut.ACTIVE,
        }:
            raise serializers.ValidationError({
                "campagne": "La campagne n'accepte pas de nouvelles opérations.",
            })
        if (
            campagne
            and utilisateur.role == User.Role.AGENT
            and not AffectationCampagne.objects.filter(
                campagne=campagne,
                agent=utilisateur,
            ).exists()
        ):
            raise serializers.ValidationError({
                "campagne": "Vous n'êtes pas affecté à cette campagne.",
            })
        donnees = valeurs.get("donnees")
        if not isinstance(donnees, dict):
            raise serializers.ValidationError({
                "donnees": "Les données de synchronisation doivent être un objet JSON.",
            })
        return valeurs

    def create(self, validated_data):
        champ_identifiant = OperationSynchronisation._meta.get_field(
            "identifiant_operation"
        )
        identifiant = validated_data.setdefault(
            "identifiant_operation",
            champ_identifiant.get_default(),
        )
        ancienne = OperationSynchronisation.objects.filter(
            identifiant_operation=identifiant
        ).first()
        if ancienne:
            if (
                ancienne.agent_id != self.context["request"].user.pk
                or ancienne.donnees != validated_data["donnees"]
                or ancienne.campagne_id != validated_data["campagne"].pk
                or ancienne.type_operation != validated_data["type_operation"]
            ):
                raise serializers.ValidationError({
                    "identifiant_operation": "Cet identifiant a déjà été utilisé pour une autre opération.",
                })
            return ancienne

        return OperationSynchronisation.objects.create(
            agent=self.context["request"].user,
            **validated_data,
        )
