from rest_framework import serializers

from .models import DemandeCarte, DocumentDemande


class DocumentDemandeSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentDemande
        fields = ("id", "demande", "fichier", "libelle", "ajoute_le")
        read_only_fields = ("id", "ajoute_le")


class DemandeCarteSerializer(serializers.ModelSerializer):
    documents = DocumentDemandeSerializer(many=True, read_only=True)

    class Meta:
        model = DemandeCarte
        fields = (
            "id",
            "reference",
            "personne",
            "type_carte",
            "campagne",
            "origine",
            "motif",
            "agent_responsable",
            "informations_specifiques",
            "statut",
            "motif_refus",
            "date_demande",
            "documents",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = (
            "id",
            "reference",
            "agent_responsable",
            "cree_le",
            "modifie_le",
        )

    def validate(self, valeurs):
        statut = valeurs.get("statut", getattr(self.instance, "statut", None))
        motif_refus = valeurs.get(
            "motif_refus",
            getattr(self.instance, "motif_refus", ""),
        )
        if statut == DemandeCarte.Statut.REFUSEE and not motif_refus.strip():
            raise serializers.ValidationError({
                "motif_refus": "Un motif est obligatoire lorsqu'une demande est refusée.",
            })
        return valeurs

    def create(self, validated_data):
        validated_data["agent_responsable"] = self.context["request"].user
        return super().create(validated_data)
