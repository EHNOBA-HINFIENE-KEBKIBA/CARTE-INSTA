from rest_framework import serializers

from apps.types_cartes.models import ChampCarte
from .models import EnregistrementExport, ProfilExport


class ProfilExportSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProfilExport
        fields = (
            "id",
            "nom",
            "type_carte",
            "format_fichier",
            "champs",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = ("id", "cree_le", "modifie_le")

    def validate_champs(self, champs):
        if not isinstance(champs, list) or not champs:
            raise serializers.ValidationError(
                "Sélectionnez au moins un champ pour ce profil."
            )
        codes = []
        for field in champs:
            if (
                not isinstance(field, dict)
                or not isinstance(field.get("code"), str)
                or not field["code"].strip()
                or not isinstance(field.get("libelle"), str)
                or not field["libelle"].strip()
            ):
                raise serializers.ValidationError(
                    "Chaque champ doit contenir un code et un libellé."
                )
            codes.append(field["code"])
        if len(set(codes)) != len(codes):
            raise serializers.ValidationError("Les champs doivent être uniques.")
        return champs

    def validate(self, valeurs):
        fields = valeurs.get("champs", getattr(self.instance, "champs", []))
        type_carte = valeurs.get(
            "type_carte",
            getattr(self.instance, "type_carte", None),
        )
        fixed_codes = {
            "reference",
            "identifiant_interne",
            "matricule",
            "nom",
            "prenoms",
            "type_carte",
            "numero_carte",
            "statut",
            "date_debut_validite",
            "date_fin_validite",
            "photo",
        }
        specific_codes = set()
        if type_carte:
            specific_codes = {
                f"champ:{code}"
                for code in ChampCarte.objects.filter(
                    type_carte=type_carte,
                    actif=True,
                    visible_export=True,
                ).values_list("code", flat=True)
            }
        invalid_codes = {
            field["code"]
            for field in fields
            if field["code"] not in fixed_codes
            and field["code"] not in specific_codes
        }
        if invalid_codes:
            raise serializers.ValidationError({
                "champs": f"Champ(s) non exportable(s) pour ce type : {', '.join(sorted(invalid_codes))}."
            })
        return valeurs


class EnregistrementExportSerializer(serializers.ModelSerializer):
    class Meta:
        model = EnregistrementExport
        fields = (
            "id",
            "reference",
            "campagne",
            "type_carte",
            "utilisateur",
            "format_fichier",
            "nombre_lignes",
            "criteres",
            "cree_le",
        )
        read_only_fields = fields
