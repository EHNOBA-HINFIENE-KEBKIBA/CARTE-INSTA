from rest_framework import serializers

from .models import AffectationCampagne, Campagne


class AffectationCampagneSerializer(serializers.ModelSerializer):
    class Meta:
        model = AffectationCampagne
        fields = ("id", "campagne", "agent", "cree_le")
        read_only_fields = ("id", "cree_le")


class CampagneSerializer(serializers.ModelSerializer):
    affectations = AffectationCampagneSerializer(
        many=True,
        read_only=True,
    )

    class Meta:
        model = Campagne
        fields = (
            "id",
            "reference",
            "nom",
            "description",
            "type_carte",
            "date_debut",
            "date_fin",
            "statut",
            "affectations",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = (
            "id",
            "reference",
            "cree_le",
            "modifie_le",
        )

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

        return valeurs