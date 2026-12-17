
from django.db import transaction
from rest_framework import serializers

from apps.attributions.models import Attribution
from apps.attributions.services import changer_statut_attribution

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
        lot = valeurs.get(
            "lot",
            getattr(self.instance, "lot", None),
        )

        attribution = valeurs.get(
            "attribution",
            getattr(self.instance, "attribution", None),
        )

        statut = valeurs.get(
            "statut",
            getattr(
                self.instance,
                "statut",
                ElementProduction.Statut.A_PRODUIRE,
            ),
        )

        motif = valeurs.get(
            "motif_defectuosite",
            getattr(self.instance, "motif_defectuosite", ""),
        )

        if lot and attribution:

            # Vérifier le statut uniquement à la création
            # ou lorsque l'attribution est remplacée.
            nouvelle_attribution = (
                self.instance is None
                or attribution.pk != self.instance.attribution_id
            )

            if nouvelle_attribution:
                if attribution.statut != Attribution.Statut.PRETE_PRODUCTION:
                    raise serializers.ValidationError({
                        "attribution": (
                            "Cette attribution n'est pas encore prête "
                            "pour la production."
                        ),
                    })

            if attribution.type_carte_id != lot.type_carte_id:
                raise serializers.ValidationError({
                    "attribution": (
                        "Le type de carte de l'attribution ne correspond "
                        "pas au type de carte du lot."
                    ),
                })

            if (
                lot.campagne_id is not None
                and attribution.campagne_id != lot.campagne_id
            ):
                raise serializers.ValidationError({
                    "attribution": (
                        "L'attribution n'appartient pas à la campagne "
                        "associée à ce lot."
                    ),
                })

            doublon = ElementProduction.objects.filter(
                attribution=attribution
            )

            if self.instance:
                doublon = doublon.exclude(pk=self.instance.pk)

            if doublon.exists():
                raise serializers.ValidationError({
                    "attribution": (
                        "Cette attribution est déjà présente dans "
                        "un autre élément de production."
                    ),
                })

        if statut in (
            ElementProduction.Statut.DEFECTUEUX,
            ElementProduction.Statut.A_REIMPRIMER,
        ) and not motif.strip():
            raise serializers.ValidationError({
                "motif_defectuosite": "Un motif est obligatoire.",
            })

        return valeurs

    @transaction.atomic
    def create(self, validated_data):
        return super().create(validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        element = super().update(instance, validated_data)

        utilisateur = self.context["request"].user

        nouveau_statut = element.statut

        # La production commence.
        if nouveau_statut == ElementProduction.Statut.EN_PRODUCTION:
            changer_statut_attribution(
                attribution=element.attribution,
                nouveau_statut=Attribution.Statut.EN_PRODUCTION,
                utilisateur=utilisateur,
                motif="La production de la carte a commencé.",
            )

        # La carte est fabriquée et disponible pour la remise.
        elif nouveau_statut == ElementProduction.Statut.PRODUIT:
            changer_statut_attribution(
                attribution=element.attribution,
                nouveau_statut=Attribution.Statut.PRETE_DELIVRANCE,
                utilisateur=utilisateur,
                motif="Carte produite et prête à être remise.",
            )

        # Une carte défectueuse doit repasser par la production.
        elif nouveau_statut in (
            ElementProduction.Statut.DEFECTUEUX,
            ElementProduction.Statut.A_REIMPRIMER,
        ):
            changer_statut_attribution(
                attribution=element.attribution,
                nouveau_statut=Attribution.Statut.EN_PRODUCTION,
                utilisateur=utilisateur,
                motif="Carte signalée comme défectueuse ou à réimprimer.",
            )

        return element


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
        read_only_fields = (
            "id",
            "reference",
            "responsable",
            "cree_le",
        )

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
        read_only_fields = (
            "id",
            "utilisateur",
            "cree_le",
        )

    def validate(self, valeurs):
        attribution = valeurs.get("attribution")
        element = valeurs.get("element_production")

        if attribution and element:

            if element.attribution_id != attribution.id:
                raise serializers.ValidationError({
                    "attribution": (
                        "L'attribution indiquée ne correspond pas "
                        "à l'élément de production."
                    ),
                })

            if element.statut not in (
                ElementProduction.Statut.DEFECTUEUX,
                ElementProduction.Statut.A_REIMPRIMER,
            ):
                raise serializers.ValidationError({
                    "element_production": (
                        "Une réimpression ne peut être demandée "
                        "que pour un élément défectueux ou à réimprimer."
                    ),
                })

        if not valeurs.get("motif", "").strip():
            raise serializers.ValidationError({
                "motif": "Le motif de réimpression est obligatoire.",
            })

        return valeurs

    def create(self, validated_data):
        validated_data["utilisateur"] = self.context["request"].user
        return super().create(validated_data)
