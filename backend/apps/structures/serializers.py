from rest_framework import serializers

from .models import (
    Appartenance,
    ConfigurationStructureType,
    Mandat,
    ModeleStructure,
    Structure,
)


class ModeleStructureSerializer(serializers.ModelSerializer):
    class Meta:
        model = ModeleStructure
        fields = (
            "id",
            "nom",
            "code",
            "categorie",
            "description",
            "niveaux",
            "actif",
            "cree_le",
        )
        read_only_fields = ("id", "cree_le")


class ConfigurationStructureTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConfigurationStructureType
        fields = (
            "id",
            "type_carte",
            "modele_origine",
            "niveaux_personnalises",
            "actif",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = ("id", "cree_le", "modifie_le")


class StructureSerializer(serializers.ModelSerializer):
    class Meta:
        model = Structure
        fields = (
            "id",
            "nom",
            "code",
            "type_structure",
            "structure_parente",
            "type_carte",
            "modele_origine",
            "active",
            "cree_le",
        )
        read_only_fields = ("id", "cree_le")

    def validate(self, valeurs):
        type_structure = valeurs.get(
            "type_structure",
            getattr(self.instance, "type_structure", None),
        )
        parent = valeurs.get(
            "structure_parente",
            getattr(self.instance, "structure_parente", None),
        )
        required_parent = {
            Structure.Type.FILIERE: Structure.Type.DEPARTEMENT,
            Structure.Type.NIVEAU: Structure.Type.FILIERE,
        }
        allowed_parents = {
            Structure.Type.FACULTE: {Structure.Type.ETABLISSEMENT},
            Structure.Type.DEPARTEMENT: {
                Structure.Type.ETABLISSEMENT,
                Structure.Type.FACULTE,
            },
            Structure.Type.FILIERE: {Structure.Type.DEPARTEMENT},
            Structure.Type.NIVEAU: {Structure.Type.FILIERE},
            Structure.Type.ETABLISSEMENT: set(),
        }

        if type_structure in required_parent and parent is None:
            raise serializers.ValidationError({
                "structure_parente": (
                    "Une filière doit être rattachée à un département."
                    if type_structure == Structure.Type.FILIERE
                    else "Un niveau doit être rattaché à une filière."
                ),
            })
        if type_structure in allowed_parents and parent:
            if parent.type_structure not in allowed_parents[type_structure]:
                raise serializers.ValidationError({
                    "structure_parente": "Le rattachement ne correspond pas au type de structure.",
                })
            if not parent.active:
                raise serializers.ValidationError({
                    "structure_parente": "La structure parente doit être active.",
                })

        current = parent
        while current:
            if self.instance and current.pk == self.instance.pk:
                raise serializers.ValidationError({
                    "structure_parente": "Une structure ne peut pas être son propre parent ou un descendant.",
                })
            current = current.structure_parente

        return valeurs


class AppartenanceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Appartenance
        fields = (
            "id",
            "personne",
            "structure",
            "fonction",
            "date_debut",
            "date_fin",
            "active",
            "document_justificatif",
            "cree_le",
        )
        read_only_fields = ("id", "cree_le")

    def validate(self, valeurs):
        date_debut = valeurs.get("date_debut", getattr(self.instance, "date_debut", None))
        date_fin = valeurs.get("date_fin", getattr(self.instance, "date_fin", None))
        if date_debut and date_fin and date_fin < date_debut:
            raise serializers.ValidationError({
                "date_fin": "La date de fin ne peut pas précéder la date de début.",
            })
        return valeurs


class MandatSerializer(serializers.ModelSerializer):
    class Meta:
        model = Mandat
        fields = (
            "id",
            "personne",
            "organisation",
            "fonction",
            "promotion",
            "date_debut",
            "date_fin_prevue",
            "date_fin_effective",
            "reference_nomination",
            "document_justificatif",
            "statut",
            "cree_le",
        )
        read_only_fields = ("id", "cree_le")

    def validate(self, valeurs):
        date_debut = valeurs.get("date_debut", getattr(self.instance, "date_debut", None))
        date_fin_prevue = valeurs.get(
            "date_fin_prevue",
            getattr(self.instance, "date_fin_prevue", None),
        )
        date_fin_effective = valeurs.get(
            "date_fin_effective",
            getattr(self.instance, "date_fin_effective", None),
        )
        if date_debut and date_fin_prevue and date_fin_prevue < date_debut:
            raise serializers.ValidationError({
                "date_fin_prevue": "La date de fin ne peut pas précéder la date de début.",
            })
        if date_debut and date_fin_effective and date_fin_effective < date_debut:
            raise serializers.ValidationError({
                "date_fin_effective": "La date effective ne peut pas précéder la date de début.",
            })
        return valeurs
