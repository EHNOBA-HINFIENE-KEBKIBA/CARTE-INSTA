from rest_framework import serializers

from .models import ElementProduction, LotProduction, Reimpression


class ElementProductionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ElementProduction
        fields = (
            "id",
            "lot",
            "attribution",
            "numero_carte",
            "statut",
            "motif_defectuosite",
            "modifie_le",
        )
        read_only_fields = ("id", "modifie_le")

    def validate(self, valeurs):
        statut = valeurs.get("statut", getattr(self.instance, "statut", None))
        motif = valeurs.get(
            "motif_defectuosite",
            getattr(self.instance, "motif_defectuosite", ""),
        )
        if statut in {
            ElementProduction.Statut.DEFECTUEUX,
            ElementProduction.Statut.A_REIMPRIMER,
        } and not motif.strip():
            raise serializers.ValidationError({
                "motif_defectuosite": "Un motif est obligatoire.",
            })
        return valeurs


class LotProductionSerializer(serializers.ModelSerializer):
    elements = ElementProductionSerializer(many=True, read_only=True)

    class Meta:
        model = LotProduction
        fields = (
            "id",
            "reference",
            "type_carte",
            "campagne",
            "responsable",
            "nombre_cartes",
            "statut",
            "observations",
            "elements",
            "cree_le",
        )
        read_only_fields = ("id", "reference", "responsable", "cree_le")

    def create(self, validated_data):
        validated_data["responsable"] = self.context["request"].user
        return super().create(validated_data)


class ReimpressionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Reimpression
        fields = (
            "id",
            "attribution",
            "element_production",
            "motif",
            "utilisateur",
            "cree_le",
        )
        read_only_fields = ("id", "utilisateur", "cree_le")

    def create(self, validated_data):
        validated_data["utilisateur"] = self.context["request"].user
        return super().create(validated_data)
