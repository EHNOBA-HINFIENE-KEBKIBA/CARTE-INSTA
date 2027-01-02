from django.utils import timezone
from django.db import transaction
from rest_framework import serializers

from apps.accounts.models import User
from apps.demandes.models import DemandeCarte
from apps.notifications.models import creer_notification
from .models import CorrectionDemande, EnregistrementValidation, ValidationFinale


class EnregistrementValidationSerializer(serializers.ModelSerializer):
    class Meta:
        model = EnregistrementValidation
        fields = ("id", "demande", "controleur", "decision", "commentaire", "cree_le")
        read_only_fields = ("id", "controleur", "cree_le")

    def validate(self, valeurs):
        demande = valeurs["demande"]
        if demande.agent_responsable_id == self.context["request"].user.pk:
            raise serializers.ValidationError({
                "demande": "Un agent ne peut pas contrôler sa propre collecte.",
            })
        if demande.statut in {
            DemandeCarte.Statut.VALIDEE,
            DemandeCarte.Statut.REFUSEE,
            DemandeCarte.Statut.ANNULEE,
            DemandeCarte.Statut.CONVERTIE,
        }:
            raise serializers.ValidationError({
                "demande": "Cette demande ne peut plus être contrôlée.",
            })
        if (
            valeurs.get("decision") == EnregistrementValidation.Decision.A_CORRIGER
            and not valeurs.get("commentaire", "").strip()
        ):
            raise serializers.ValidationError({
                "commentaire": "Précisez les corrections demandées.",
            })
        return valeurs

    @transaction.atomic
    def create(self, validated_data):
        decision = validated_data["decision"]
        demande = validated_data["demande"]
        validated_data["controleur"] = self.context["request"].user
        enregistrement = super().create(validated_data)
        if decision == EnregistrementValidation.Decision.ACCEPTEE:
            demande.statut = DemandeCarte.Statut.CONTROLEE
        elif decision == EnregistrementValidation.Decision.A_CORRIGER:
            demande.statut = DemandeCarte.Statut.A_CORRIGER
        else:
            demande.statut = DemandeCarte.Statut.REFUSEE
            demande.motif_refus = validated_data.get("commentaire", "")
        demande.save(update_fields=("statut", "motif_refus", "modifie_le"))
        if demande.agent_responsable:
            creer_notification(
                demande.agent_responsable,
                f"Mise à jour de la demande {demande.reference}",
                f"Le contrôle de votre demande a abouti à la décision : {enregistrement.get_decision_display()}.",
            )
        return enregistrement


class CorrectionDemandeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CorrectionDemande
        fields = (
            "id",
            "demande",
            "auteur",
            "champ_concerne",
            "description",
            "resolue",
            "cree_le",
            "resolue_le",
        )
        read_only_fields = ("id", "auteur", "cree_le", "resolue_le")

    @transaction.atomic
    def create(self, validated_data):
        validated_data["auteur"] = self.context["request"].user
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if validated_data.get("resolue") and not instance.resolue:
            validated_data["resolue_le"] = timezone.now()
        return super().update(instance, validated_data)


class ValidationFinaleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ValidationFinale
        fields = ("id", "demande", "responsable", "decision", "commentaire", "cree_le")
        read_only_fields = ("id", "responsable", "cree_le")

    def validate(self, valeurs):
        demande = valeurs["demande"]
        if demande.statut not in {
            DemandeCarte.Statut.CONTROLEE,
            DemandeCarte.Statut.EN_ATTENTE_VALIDATION,
        }:
            raise serializers.ValidationError({
                "demande": "La demande doit d'abord passer le contrôle interne.",
            })
        if demande.agent_responsable_id == self.context["request"].user.pk:
            raise serializers.ValidationError({
                "demande": "Le collecteur ne peut pas valider définitivement sa demande.",
            })
        decision = valeurs["decision"]
        if decision in {
            ValidationFinale.Decision.A_CORRIGER,
            ValidationFinale.Decision.REFUSEE,
        } and not valeurs.get("commentaire", "").strip():
            raise serializers.ValidationError({
                "commentaire": "Un commentaire est obligatoire pour cette décision.",
            })
        return valeurs

    @transaction.atomic
    def create(self, validated_data):
        demande = validated_data["demande"]
        decision = validated_data["decision"]
        validated_data["responsable"] = self.context["request"].user
        validation = super().create(validated_data)
        if decision == ValidationFinale.Decision.VALIDEE:
            demande.statut = DemandeCarte.Statut.VALIDEE
        elif decision == ValidationFinale.Decision.A_CORRIGER:
            demande.statut = DemandeCarte.Statut.A_CORRIGER
        else:
            demande.statut = DemandeCarte.Statut.REFUSEE
            demande.motif_refus = validated_data.get("commentaire", "")
        demande.save(update_fields=("statut", "motif_refus", "modifie_le"))
        if demande.agent_responsable:
            creer_notification(
                demande.agent_responsable,
                f"Décision pour la demande {demande.reference}",
                f"La décision finale est : {validation.get_decision_display()}.",
            )
        return validation
