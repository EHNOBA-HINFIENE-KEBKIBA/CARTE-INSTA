
from django.db import IntegrityError, transaction
from rest_framework import serializers

from apps.attributions.models import Attribution
from apps.attributions.services import changer_statut_attribution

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
        read_only_fields = (
            "id",
            "agent",
            "cree_le",
        )

    def validate(self, valeurs):
        attribution = valeurs.get(
            "attribution",
            getattr(self.instance, "attribution", None),
        )

        statut = valeurs.get(
            "statut",
            Delivrance.Statut.DELIVREE,
        )

        beneficiaire_identifie = valeurs.get(
            "beneficiaire_identifie",
            False,
        )

        if attribution is None:
            raise serializers.ValidationError({
                "attribution": "L'attribution est obligatoire.",
            })

        if attribution.statut != Attribution.Statut.PRETE_DELIVRANCE:
            raise serializers.ValidationError({
                "attribution": (
                    "La carte doit être prête à être remise "
                    "avant toute opération de délivrance."
                ),
            })

        if statut == Delivrance.Statut.DELIVREE:
            if not beneficiaire_identifie:
                raise serializers.ValidationError({
                    "beneficiaire_identifie": (
                        "Le bénéficiaire doit être identifié "
                        "avant la remise de la carte."
                    ),
                })

            deja_delivree = Delivrance.objects.filter(
                attribution=attribution,
                statut=Delivrance.Statut.DELIVREE,
            )

            if deja_delivree.exists():
                raise serializers.ValidationError({
                    "attribution": "Cette carte a déjà été délivrée.",
                })

        return valeurs

    def create(self, validated_data):
        attribution = validated_data["attribution"]

        try:
            with transaction.atomic():

                attribution = Attribution.objects.select_for_update().get(
                    pk=attribution.pk
                )

                if attribution.statut != Attribution.Statut.PRETE_DELIVRANCE:
                    raise serializers.ValidationError({
                        "attribution": (
                            "Cette attribution n'est plus disponible "
                            "pour la délivrance."
                        ),
                    })

                validated_data["attribution"] = attribution
                validated_data["agent"] = self.context["request"].user

                delivrance = super().create(validated_data)

                # Une carte refusée ou indisponible ne devient pas active.
                if delivrance.statut == Delivrance.Statut.DELIVREE:
                    changer_statut_attribution(
                        attribution=attribution,
                        nouveau_statut=Attribution.Statut.ACTIVE,
                        utilisateur=self.context["request"].user,
                        motif="Carte remise au bénéficiaire.",
                    )

                return delivrance

        except IntegrityError as erreur:
            raise serializers.ValidationError({
                "attribution": "Cette carte a déjà été délivrée.",
            }) from erreur
