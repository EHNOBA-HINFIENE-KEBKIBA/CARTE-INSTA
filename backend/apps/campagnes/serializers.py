from rest_framework import serializers

from apps.accounts.models import User
from .models import AffectationCampagne, Campagne, ElementCampagneAutorise
from .services import structures_autorisees_pour_campagne
from apps.types_cartes.serializers import ChampCarteSerializer
from apps.structures.serializers import StructureSerializer


def snapshot_formulaire(type_carte):
    configuration = getattr(type_carte, "configuration_structure", None)
    niveaux = (
        configuration.niveaux_personnalises
        if configuration and configuration.niveaux_personnalises
        else (
            configuration.modele_origine.niveaux
            if configuration
            else []
        )
    )
    return {
        "version": type_carte.configuration_version,
        "type_carte": {
            "id": type_carte.pk,
            "nom": type_carte.nom,
            "code": type_carte.code,
            "categorie": type_carte.categorie,
            "photographie_obligatoire": type_carte.photographie_obligatoire,
            "documents_obligatoires": type_carte.documents_obligatoires,
        },
        "champs": ChampCarteSerializer(
            type_carte.champs.filter(actif=True),
            many=True,
        ).data,
        "structure": {
            "niveaux": niveaux,
        },
    }


class AffectationCampagneSerializer(serializers.ModelSerializer):
    agent_email = serializers.EmailField(source="agent.email", read_only=True)
    agent_nom = serializers.SerializerMethodField()

    class Meta:
        model = AffectationCampagne
        fields = ("id", "campagne", "agent", "agent_email", "agent_nom", "cree_le")
        read_only_fields = ("id", "cree_le")

    def get_agent_nom(self, instance):
        return " ".join(
            part for part in (instance.agent.first_name, instance.agent.last_name) if part
        )


class ElementCampagneAutoriseSerializer(serializers.ModelSerializer):
    class Meta:
        model = ElementCampagneAutorise
        fields = ("id", "campagne", "structure", "cree_le")
        read_only_fields = ("id", "cree_le")

    def validate(self, valeurs):
        campagne = valeurs.get(
            "campagne",
            getattr(self.instance, "campagne", None),
        )
        structure = valeurs.get(
            "structure",
            getattr(self.instance, "structure", None),
        )
        if (
            campagne
            and structure
            and structure.type_carte_id
            and structure.type_carte_id != campagne.type_carte_id
        ):
            raise serializers.ValidationError({
                "structure": "Cet élément n'appartient pas au type de carte de la campagne.",
            })
        return valeurs


class CampagneSerializer(serializers.ModelSerializer):
    affectations = AffectationCampagneSerializer(
        many=True,
        read_only=True,
    )
    elements_structure_autorises = serializers.SerializerMethodField()
    formulaire_snapshot = serializers.JSONField(read_only=True)
    structures_autorisees = serializers.SerializerMethodField()

    class Meta:
        model = Campagne
        fields = (
            "id",
            "reference",
            "nom",
            "description",
            "instructions",
            "type_carte",
            "date_debut",
            "date_fin",
            "annee_academique",
            "statut",
            "collecte_publique_active",
            "jeton_public",
            "formulaire_version",
            "formulaire_snapshot",
            "affectations",
            "elements_structure_autorises",
            "structures_autorisees",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = (
            "id",
            "reference",
            "jeton_public",
            "formulaire_version",
            "cree_le",
            "modifie_le",
        )

    def get_elements_structure_autorises(self, instance):
        return list(
            instance.elements_structure_autorises.values_list("structure_id", flat=True)
        )

    def get_structures_autorisees(self, instance):
        structures = structures_autorisees_pour_campagne(instance)
        return StructureSerializer(structures, many=True).data

    def validate(self, valeurs):
        date_debut = valeurs.get(
            "date_debut",
            getattr(self.instance, "date_debut", None),
        )
        date_fin = valeurs.get(
            "date_fin",
            getattr(self.instance, "date_fin", None),
        )

        if date_debut and date_fin and date_fin < date_debut:
            raise serializers.ValidationError({
                "date_fin": "La date de fin ne peut pas précéder la date de début.",
            })

        if self.instance:
            locked_statuses = {
                Campagne.Statut.ACTIVE,
                Campagne.Statut.SUSPENDUE,
            }
            if (
                self.instance.formulaire_snapshot
                and "type_carte" in valeurs
                and valeurs["type_carte"] != self.instance.type_carte
            ):
                raise serializers.ValidationError({
                    "type_carte": "Le type de carte ne peut pas changer après la création du snapshot.",
                })
            if self.instance.statut in locked_statuses:
                if "type_carte" in valeurs and valeurs["type_carte"] != self.instance.type_carte:
                    raise serializers.ValidationError({
                        "type_carte": "Le type de carte est verrouillé pendant une collecte ouverte ou suspendue.",
                    })

        return valeurs

    def create(self, validated_data):
        campagne = Campagne(**validated_data)
        if campagne.statut == Campagne.Statut.ACTIVE:
            campagne.formulaire_snapshot = snapshot_formulaire(campagne.type_carte)
            campagne.formulaire_version = campagne.type_carte.configuration_version
        campagne.save()
        return campagne

    def update(self, instance, validated_data):
        status_initial = instance.statut
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if (
            instance.statut == Campagne.Statut.ACTIVE
            and status_initial != Campagne.Statut.ACTIVE
            and not instance.formulaire_snapshot
        ):
            instance.formulaire_snapshot = snapshot_formulaire(instance.type_carte)
            instance.formulaire_version = instance.type_carte.configuration_version
        instance.save()
        return instance

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        request = self.context.get("request")
        if request and request.user.role == User.Role.AGENT:
            representation["affectations"] = [
                {
                    "id": affectation["id"],
                    "campagne": affectation["campagne"],
                    "agent": affectation["agent"],
                    "cree_le": affectation["cree_le"],
                }
                for affectation in representation["affectations"]
                if affectation["agent"] == request.user.pk
            ]
        return representation