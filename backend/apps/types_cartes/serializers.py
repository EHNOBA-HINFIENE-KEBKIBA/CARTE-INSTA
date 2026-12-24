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
            "type_structure",
            "obligatoire",
            "aide",
            "valeur_defaut",
            "longueur_minimale",
            "longueur_maximale",
            "ordre_affichage",
            "visible_export",
            "afficher_sur_carte",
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

        if type_champ in (
            ChampCarte.TypeChamp.LISTE,
            ChampCarte.TypeChamp.CHOIX_UNIQUE,
            ChampCarte.TypeChamp.CHOIX_MULTIPLE,
        ) and not options:
            raise serializers.ValidationError({
                "options": "Une liste de choix doit contenir au moins une option.",
            })

        structure_type = valeurs.get(
            "type_structure",
            getattr(self.instance, "type_structure", ""),
        )
        if type_champ != ChampCarte.TypeChamp.STRUCTURE and structure_type:
            raise serializers.ValidationError({
                "type_structure": "Le type de structure ne s'applique qu'à un champ Structure.",
            })

        if not code.isidentifier():
            raise serializers.ValidationError({
                "code": "Le code doit être un identifiant valide.",
            })

        longueur_minimale = valeurs.get(
            "longueur_minimale",
            getattr(self.instance, "longueur_minimale", None),
        )
        longueur_maximale = valeurs.get(
            "longueur_maximale",
            getattr(self.instance, "longueur_maximale", None),
        )
        if (
            longueur_minimale is not None
            and longueur_maximale is not None
            and longueur_minimale > longueur_maximale
        ):
            raise serializers.ValidationError({
                "longueur_minimale": "La longueur minimale ne peut pas dépasser la longueur maximale.",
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
            "categorie",
            "configuration_version",
            "photographie_obligatoire",
            "documents_obligatoires",
            "duree_validite_jours",
            "actif",
            "champs",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = (
            "id",
            "configuration_version",
            "cree_le",
            "modifie_le",
        )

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
        if champs is not None:
            from apps.campagnes.models import Campagne

            campagne_ouverte = Campagne.objects.filter(
                type_carte=instance,
                statut__in=(Campagne.Statut.ACTIVE, Campagne.Statut.SUSPENDUE),
            ).exists()
            configuration_modifiee = any(
                key in validated_data
                for key in ("photographie_obligatoire", "documents_obligatoires")
            )
            if campagne_ouverte and (configuration_modifiee or champs is not None):
                raise serializers.ValidationError({
                    "champs": "La configuration du formulaire est verrouillée tant qu'une campagne liée est ouverte ou suspendue.",
                })

        for champ, valeur in validated_data.items():
            setattr(instance, champ, valeur)

        if champs is not None or validated_data:
            instance.configuration_version += 1
        instance.save()

        if champs is not None:
            codes_actifs = {champ["code"] for champ in champs}
            instance.champs.exclude(code__in=codes_actifs).update(actif=False)

            for champ in champs:
                code = champ["code"]
                ChampCarte.objects.update_or_create(
                    type_carte=instance,
                    code=code,
                    defaults=champ,
                )

        return instance