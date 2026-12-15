from rest_framework import serializers
from django.db import IntegrityError, transaction

from apps.attributions.models import Attribution
from .models import Delivrance


class DelivranceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Delivrance
        fields = (
            "id",
            "attribution",
            "beneficiaire_identifie",
            "date_remise",
            "agent",
            "statut",
            "observation",
            "cree_le",
        )
        read_only_fields = ("id", "agent", "cree_le")

    def validate(self, valeurs):
        if (
            valeurs.get("statut", getattr(self.instance, "statut", None))
            == Delivrance.Statut.DELIVREE
            and not valeurs.get(
                "beneficiaire_identifie",
                getattr(self.instance, "beneficiaire_identifie", False),
            )
        ):
            raise serializers.ValidationError({
                "beneficiaire_identifie": "Le bénéficiaire doit être identifié.",
            })

        attribution = valeurs.get(
            "attribution",
            getattr(self.instance, "attribution", None),
        )
        if attribution and attribution.statut not in {
            Attribution.Statut.PRODUITE,
            Attribution.Statut.PRETE_DELIVRANCE,
            Attribution.Statut.DELIVREE,
            Attribution.Statut.ACTIVE,
        }:
            raise serializers.ValidationError({
                "attribution": "La carte doit être produite avant sa délivrance.",
            })
        if (
            attribution
            and valeurs.get(
                "statut",
                getattr(self.instance, "statut", Delivrance.Statut.DELIVREE),
            )
            == Delivrance.Statut.DELIVREE
            and Delivrance.objects.filter(
                attribution=attribution,
                statut=Delivrance.Statut.DELIVREE,
            ).exclude(pk=getattr(self.instance, "pk", None)).exists()
        ):
            raise serializers.ValidationError({
                "attribution": "Cette carte a déjà été délivrée.",
            })
        return valeurs

    def create(self, validated_data):
        validated_data["agent"] = self.context["request"].user
        try:
            with transaction.atomic():
                delivrance = super().create(validated_data)
                self._mettre_a_jour_attribution(delivrance)
        except IntegrityError as erreur:
            raise serializers.ValidationError({
                "attribution": "Cette carte a déjà été délivrée.",
            }) from erreur
        return delivrance

    def update(self, instance, validated_data):
        with transaction.atomic():
            delivrance = super().update(instance, validated_data)
            self._mettre_a_jour_attribution(delivrance)
        return delivrance

    @staticmethod
    def _mettre_a_jour_attribution(delivrance):
        if delivrance.statut == Delivrance.Statut.DELIVREE:
            attribution = delivrance.attribution
            attribution.statut = Attribution.Statut.ACTIVE
            attribution.save(update_fields=("statut", "modifie_le"))
