from datetime import date
from decimal import Decimal, InvalidOperation

from rest_framework import serializers

from apps.types_cartes.models import ChampCarte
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
            "source_collecte",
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
            "source_collecte",
            "cree_le",
            "modifie_le",
        )

    def validate(self, valeurs):
        type_carte = valeurs.get(
            "type_carte",
            getattr(self.instance, "type_carte", None),
        )
        campagne = valeurs.get(
            "campagne",
            getattr(self.instance, "campagne", None),
        )
        personne = valeurs.get(
            "personne",
            getattr(self.instance, "personne", None),
        )
        motif = valeurs.get(
            "motif",
            getattr(self.instance, "motif", None),
        )
        if (
            campagne
            and personne
            and motif == DemandeCarte.Motif.PREMIERE_DELIVRANCE
            and not getattr(self, "instance", None)
        ):
            if DemandeCarte.objects.filter(
                campagne=campagne,
                personne=personne,
                motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            ).exclude(statut__in=(DemandeCarte.Statut.ANNULEE, DemandeCarte.Statut.REFUSEE)).exists():
                raise serializers.ValidationError({
                    "non_field_errors": "Un dossier ordinaire existe déjà pour cette personne dans cette campagne.",
                })
        informations = valeurs.get(
            "informations_specifiques",
            getattr(self.instance, "informations_specifiques", {}),
        )
        if not isinstance(informations, dict):
            raise serializers.ValidationError({
                "informations_specifiques": "Les informations spécifiques doivent être un objet.",
            })
        champs = {
            champ.code: champ
            for champ in type_carte.champs.filter(actif=True)
        } if type_carte else {}
        erreurs = {}

        for code in informations.keys() - champs.keys():
            erreurs[code] = "Ce champ n'est pas configuré pour ce type de carte."

        for code, champ in champs.items():
            valeur = informations.get(code)
            if valeur in (None, ""):
                if champ.obligatoire:
                    erreurs[code] = "Ce champ est obligatoire."
                continue

            if champ.type_champ in (
                ChampCarte.TypeChamp.TEXTE,
                ChampCarte.TypeChamp.TEXTE_LONG,
                ChampCarte.TypeChamp.TELEPHONE,
                ChampCarte.TypeChamp.EMAIL,
                ChampCarte.TypeChamp.MATRICULE,
            ):
                if not isinstance(valeur, str):
                    erreurs[code] = "Saisissez une valeur textuelle."
                    continue
                if champ.longueur_minimale and len(valeur) < champ.longueur_minimale:
                    erreurs[code] = f"La longueur minimale est de {champ.longueur_minimale} caractères."
                if champ.longueur_maximale and len(valeur) > champ.longueur_maximale:
                    erreurs[code] = f"La longueur maximale est de {champ.longueur_maximale} caractères."
                if champ.type_champ == ChampCarte.TypeChamp.EMAIL:
                    try:
                        serializers.EmailField().run_validation(valeur)
                    except serializers.ValidationError:
                        erreurs[code] = "Saisissez une adresse e-mail valide."
            elif champ.type_champ in (
                ChampCarte.TypeChamp.NOMBRE,
                ChampCarte.TypeChamp.NOMBRE_DECIMAL,
            ):
                if isinstance(valeur, bool):
                    erreurs[code] = "Saisissez une valeur numérique."
                else:
                    try:
                        nombre = Decimal(str(valeur))
                    except (InvalidOperation, ValueError):
                        erreurs[code] = "Saisissez une valeur numérique."
                    else:
                        if not nombre.is_finite():
                            erreurs[code] = "Saisissez une valeur numérique finie."
                        elif (
                            champ.type_champ == ChampCarte.TypeChamp.NOMBRE
                            and nombre != nombre.to_integral_value()
                        ):
                            erreurs[code] = "Saisissez un nombre entier."
            elif champ.type_champ == ChampCarte.TypeChamp.DATE:
                if not isinstance(valeur, str):
                    erreurs[code] = "Saisissez une date au format AAAA-MM-JJ."
                else:
                    try:
                        date.fromisoformat(valeur)
                    except ValueError:
                        erreurs[code] = "Saisissez une date au format AAAA-MM-JJ."
            elif champ.type_champ == ChampCarte.TypeChamp.LISTE:
                if valeur not in champ.options:
                    erreurs[code] = "Choisissez une option de la liste."
            elif champ.type_champ == ChampCarte.TypeChamp.CHOIX_UNIQUE:
                if valeur not in champ.options:
                    erreurs[code] = "Choisissez une seule option valide."
            elif champ.type_champ == ChampCarte.TypeChamp.CHOIX_MULTIPLE:
                if not isinstance(valeur, list) or any(
                    option not in champ.options for option in valeur
                ):
                    erreurs[code] = "Choisissez uniquement des options valides."
            elif champ.type_champ == ChampCarte.TypeChamp.BOOLEEN:
                if not isinstance(valeur, bool):
                    erreurs[code] = "Choisissez Oui ou Non."
            elif champ.type_champ == ChampCarte.TypeChamp.STRUCTURE:
                try:
                    identifiant = int(valeur)
                except (TypeError, ValueError):
                    erreurs[code] = "Sélectionnez une structure valide."
                else:
                    from apps.structures.models import Structure

                    if not Structure.objects.filter(pk=identifiant, active=True).exists():
                        erreurs[code] = "Sélectionnez une structure active."

        if erreurs:
            raise serializers.ValidationError({
                "informations_specifiques": erreurs,
            })

        if campagne:
            autorises = list(
                campagne.elements_structure_autorises.values_list("structure_id", flat=True)
            )
            if autorises:
                for code, champ in champs.items():
                    if champ.type_champ == ChampCarte.TypeChamp.STRUCTURE:
                        valeur = informations.get(code)
                        if valeur not in (None, ""):
                            try:
                                identifiant = int(valeur)
                            except (TypeError, ValueError):
                                continue
                            if identifiant not in autorises:
                                raise serializers.ValidationError({
                                    "informations_specifiques": {
                                        code: "Cette structure n'est pas autorisée pour la campagne.",
                                    },
                                })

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
        utilisateur = self.context["request"].user
        validated_data["agent_responsable"] = (
            utilisateur if utilisateur.is_authenticated else None
        )
        return super().create(validated_data)
