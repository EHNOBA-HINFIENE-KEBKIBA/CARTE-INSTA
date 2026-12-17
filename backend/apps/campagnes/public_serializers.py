from pathlib import Path

from PIL import Image, UnidentifiedImageError
from rest_framework import serializers


class PublicSubmissionSerializer(serializers.Serializer):
    cle_idempotence = serializers.UUIDField()
    nom = serializers.CharField(max_length=150)
    prenoms = serializers.CharField(max_length=200)
    sexe = serializers.ChoiceField(
        choices=(("HOMME", "Homme"), ("FEMME", "Femme"), ("AUTRE", "Autre")),
        required=False,
        allow_blank=True,
    )
    date_naissance = serializers.DateField(required=False, allow_null=True)
    lieu_naissance = serializers.CharField(max_length=150, required=False, allow_blank=True)
    ville_residence = serializers.CharField(max_length=150, required=False, allow_blank=True)
    nationalite = serializers.CharField(max_length=100, required=False, allow_blank=True)
    telephone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    matricule = serializers.CharField(max_length=100, required=False, allow_blank=True)
    informations_specifiques = serializers.JSONField(default=dict)
    photographie = serializers.ImageField(required=False, allow_empty_file=False)
    documents = serializers.ListField(
        child=serializers.FileField(allow_empty_file=False),
        required=False,
        write_only=True,
    )

    def validate_nom(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Le nom est obligatoire.")
        return value

    def validate_prenoms(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Le prénom est obligatoire.")
        return value

    def validate_matricule(self, value):
        return value.strip()

    def validate_informations_specifiques(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Fournissez un objet de champs.")
        return value

    def validate_photographie(self, image):
        if image.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("La photo ne peut pas dépasser 5 Mo.")
        return image

    def validate_documents(self, documents):
        for document in documents:
            extension = Path(document.name).suffix.lower()
            if extension not in {".pdf", ".jpg", ".jpeg", ".png"}:
                raise serializers.ValidationError(
                    "Les justificatifs doivent être au format PDF, JPEG ou PNG."
                )
            if document.size > 10 * 1024 * 1024:
                raise serializers.ValidationError(
                    "Chaque justificatif ne peut pas dépasser 10 Mo."
                )
            if extension == ".pdf":
                signature = document.read(5)
                document.seek(0)
                if signature != b"%PDF-":
                    raise serializers.ValidationError(
                        "Un justificatif PDF est invalide."
                    )
            else:
                try:
                    with Image.open(document) as image:
                        image.verify()
                except (OSError, UnidentifiedImageError) as error:
                    raise serializers.ValidationError(
                        "Un justificatif image est invalide."
                    ) from error
                finally:
                    document.seek(0)
        return documents

    def to_internal_value(self, data):
        if data.get("date_naissance") == "":
            data = data.copy()
            data["date_naissance"] = None
        return super().to_internal_value(data)

    def validate(self, values):
        if self.context["photographie_obligatoire"] and not values.get("photographie"):
            raise serializers.ValidationError({
                "photographie": "Une photographie est obligatoire pour cette campagne.",
            })
        if not values.get("matricule") and not (
            values.get("email") and values.get("date_naissance")
        ):
            raise serializers.ValidationError({
                "matricule": "Un matricule ou un e-mail avec la date de naissance est nécessaire pour protéger la campagne contre les doublons.",
            })
        if (
            self.context["documents_obligatoires"]
            and not values.get("documents")
        ):
            raise serializers.ValidationError({
                "documents": "Ajoutez au moins un document justificatif.",
            })
        return values
