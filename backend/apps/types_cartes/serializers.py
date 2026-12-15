from rest_framework import serializers

from .models import ChampCarte, TypeCarte


class ChampCarteSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChampCarte
        fields = (
            "id",
            "libelle",
            "code",
            "type_champ",
            "obligatoire",
            "valeur_defaut",
            "longueur_maximale",
            "ordre_affichage",
            "visible_export",
            "options",
            "actif",
        )
        read_only_fields = ("id",)

    def validate(self, valeurs):
        type_champ = valeurs.get(
            "type_champ",
            getattr(self.instance, "type_champ", None),
        )
        options = valeurs.get(
            "options",
            getattr(self.instance, "options", []),
        )
        code = valeurs.get(
            "code",
            getattr(self.instance, "code", ""),
        )

        if type_champ == ChampCarte.TypeChamp.LISTE and not options:
            raise serializers.ValidationError({
                "options": "Une liste de choix doit contenir au moins une option.",
            })

        if not code.isidentifier():
            raise serializers.ValidationError({
                "code": "Le code doit être un identifiant valide.",
            })

        return valeurs


class TypeCarteSerializer(serializers.ModelSerializer):
    champs = ChampCarteSerializer(many=True, required=False)

    class Meta:
        model = TypeCarte
        fields = (
            "id",
            "nom",
            "code",
            "description",
            "photographie_obligatoire",
            "documents_obligatoires",
            "duree_validite_jours",
            "actif",
            "champs",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = ("id", "cree_le", "modifie_le")

    def validate_code(self, valeur):
        valeur = valeur.strip()

        if not valeur:
            raise serializers.ValidationError(
                "Le code du type de carte est obligatoire."
            )

        if not valeur.isidentifier():
            raise serializers.ValidationError(
                "Le code doit être un identifiant valide."
            )

        return valeur

    def create(self, validated_data):
        champs = validated_data.pop("champs", [])
        type_carte = TypeCarte.objects.create(**validated_data)

        for champ in champs:
            ChampCarte.objects.create(
                type_carte=type_carte,
                **champ,
            )

        return type_carte

    def update(self, instance, validated_data):
        champs = validated_data.pop("champs", None)

        for champ, valeur in validated_data.items():
            setattr(instance, champ, valeur)

        instance.save()

        if champs is not None:
            instance.champs.all().delete()

            for champ in champs:
                ChampCarte.objects.create(
                    type_carte=instance,
                    **champ,
                )

        return instance