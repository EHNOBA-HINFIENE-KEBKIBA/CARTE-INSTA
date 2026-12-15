from rest_framework import serializers

from .models import Attribution, HistoriqueAttribution


class HistoriqueAttributionSerializer(serializers.ModelSerializer):
    class Meta:
        model = HistoriqueAttribution
        fields = (
            "id",
            "ancien_statut",
            "nouveau_statut",
            "motif",
            "utilisateur",
            "cree_le",
        )
        read_only_fields = ("id", "utilisateur", "cree_le")


class AttributionSerializer(serializers.ModelSerializer):
    historique = HistoriqueAttributionSerializer(many=True, read_only=True)
    motif_historique = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
        max_length=500,
    )

    class Meta:
        model = Attribution
        fields = (
            "id",
            "reference",
            "personne",
            "type_carte",
            "demande_origine",
            "campagne",
            "date_attribution",
            "date_debut_validite",
            "date_fin_validite",
            "statut",
            "numero_carte",
            "attribution_remplacee",
            "motif_remplacement",
            "motif_historique",
            "historique",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = ("id", "reference", "cree_le", "modifie_le")

    def validate(self, valeurs):
        debut = valeurs.get(
            "date_debut_validite",
            getattr(self.instance, "date_debut_validite", None),
        )
        fin = valeurs.get(
            "date_fin_validite",
            getattr(self.instance, "date_fin_validite", None),
        )
        if debut and fin and fin < debut:
            raise serializers.ValidationError({
                "date_fin_validite": "La date de fin ne peut pas précéder la date de début.",
            })

        remplacement = valeurs.get(
            "motif_remplacement",
            getattr(self.instance, "motif_remplacement", ""),
        )
        attribution_remplacee = valeurs.get(
            "attribution_remplacee",
            getattr(self.instance, "attribution_remplacee", None),
        )
        if remplacement and not attribution_remplacee:
            raise serializers.ValidationError({
                "attribution_remplacee": "Une attribution remplacée doit être indiquée.",
            })
        return valeurs

    def create(self, validated_data):
        demande = validated_data["demande_origine"]
        if demande.statut != demande.Statut.VALIDEE:
            raise serializers.ValidationError({
                "demande_origine": "Une attribution ne peut être créée qu'à partir d'une demande validée.",
            })
        return super().create(validated_data)

    def update(self, instance, validated_data):
        ancien_statut = instance.statut
        nouveau_statut = validated_data.get("statut", ancien_statut)
        motif = validated_data.pop("motif_historique", "")
        instance = super().update(instance, validated_data)
        if ancien_statut != nouveau_statut:
            HistoriqueAttribution.objects.create(
                attribution=instance,
                utilisateur=self.context["request"].user,
                ancien_statut=ancien_statut,
                nouveau_statut=nouveau_statut,
                motif=motif,
            )
        return instance
