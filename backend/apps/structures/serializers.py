from rest_framework import serializers

from .models import Appartenance, Mandat, Structure


class StructureSerializer(serializers.ModelSerializer):
    class Meta:
        model = Structure
        fields = (
            "id",
            "nom",
            "code",
            "type_structure",
            "structure_parente",
            "active",
            "cree_le",
        )
        read_only_fields = ("id", "cree_le")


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
