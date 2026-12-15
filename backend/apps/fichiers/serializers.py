from pathlib import Path

from rest_framework import serializers

from .models import FichierLie


class FichierLieSerializer(serializers.ModelSerializer):
    fichier = serializers.FileField(use_url=False)

    class Meta:
        model = FichierLie
        fields = (
            "id",
            "personne",
            "demande",
            "type_fichier",
            "libelle",
            "fichier",
            "ajoute_par",
            "ajoute_le",
        )
        read_only_fields = ("id", "ajoute_par", "ajoute_le")

    def validate(self, valeurs):
        personne = valeurs.get("personne")
        demande = valeurs.get("demande")
        fichier = valeurs.get("fichier")
        if fichier:
            if fichier.size > 10 * 1024 * 1024:
                raise serializers.ValidationError({
                    "fichier": "La taille maximale autorisée est de 10 Mo.",
                })
            if Path(fichier.name).suffix.lower() not in {".pdf", ".jpg", ".jpeg", ".png"}:
                raise serializers.ValidationError({
                    "fichier": "Format de fichier non autorisé.",
                })
        if bool(personne) == bool(demande):
            raise serializers.ValidationError(
                "Associez le fichier à une personne ou à une demande, mais pas aux deux."
            )
        if (
            valeurs.get("type_fichier") == FichierLie.TypeFichier.PHOTOGRAPHIE
            and not personne
        ):
            raise serializers.ValidationError({
                "personne": "Une photographie doit être liée à une personne.",
            })
        if (
            valeurs.get("type_fichier") == FichierLie.TypeFichier.PHOTOGRAPHIE
            and Path(valeurs["fichier"].name).suffix.lower()
            not in {".jpg", ".jpeg", ".png"}
        ):
            raise serializers.ValidationError({
                "fichier": "Une photographie doit être au format JPEG ou PNG.",
            })
        return valeurs

    def create(self, validated_data):
        validated_data["ajoute_par"] = self.context["request"].user
        return super().create(validated_data)
