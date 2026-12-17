from django.db.models import Q
from rest_framework import serializers

from .models import HistoriquePersonne, IdentifiantPersonne, Personne


class IdentifiantPersonneSerializer(serializers.ModelSerializer):
    class Meta:
        model = IdentifiantPersonne
        fields = ("id", "type_identifiant", "valeur")
        read_only_fields = ("id",)


class PersonneSerializer(serializers.ModelSerializer):
    identifiants = IdentifiantPersonneSerializer(many=True, required=False)

    class Meta:
        model = Personne
        fields = (
            "id",
            "identifiant_interne",
            "nom",
            "prenoms",
            "sexe",
            "date_naissance",
            "lieu_naissance",
            "ville_residence",
            "nationalite",
            "telephone",
            "email",
            "photographie",
            "statut",
            "identifiants",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = (
            "id",
            "identifiant_interne",
            "cree_le",
            "modifie_le",
        )

    def validate(self, valeurs):
        if valeurs.get("nom") is not None:
            valeurs["nom"] = valeurs["nom"].strip()
        if valeurs.get("prenoms") is not None:
            valeurs["prenoms"] = valeurs["prenoms"].strip()
        if not valeurs.get("nom", getattr(self.instance, "nom", "")).strip():
            raise serializers.ValidationError({"nom": "Ce champ est obligatoire."})
        if not valeurs.get("prenoms", getattr(self.instance, "prenoms", "")).strip():
            raise serializers.ValidationError({"prenoms": "Ce champ est obligatoire."})
        return valeurs

    def creer_doublons(self, instance):
        requete = Q()
        identifiants = instance.identifiants.values_list("valeur", flat=True)
        if identifiants:
            correspondances = IdentifiantPersonne.objects.filter(
                valeur__in=identifiants
            ).exclude(personne=instance).values_list("personne_id", flat=True)
            requete |= Q(id__in=correspondances)

        if instance.date_naissance:
            requete |= Q(
                date_naissance=instance.date_naissance,
                nom__iexact=instance.nom,
                prenoms__iexact=instance.prenoms,
            )

        requete |= Q(
            nom__iexact=instance.nom,
            prenoms__iexact=instance.prenoms,
            telephone=instance.telephone,
        ) if instance.telephone else requete

        return Personne.objects.filter(requete).exclude(pk=instance.pk).distinct()

    def create(self, validated_data):
        identifiants = validated_data.pop("identifiants", [])
        instance = Personne.objects.create(**validated_data)
        for identifiant in identifiants:
            IdentifiantPersonne.objects.create(personne=instance, **identifiant)

        HistoriquePersonne.objects.create(
            personne=instance,
            utilisateur=self.context["request"].user,
            action="CREATION",
            nouvelles_valeurs=PersonneSerializer(instance, context=self.context).data,
        )
        return instance

    def update(self, instance, validated_data):
        identifiants = validated_data.pop("identifiants", None)
        anciennes_valeurs = PersonneSerializer(instance, context=self.context).data

        for champ, valeur in validated_data.items():
            setattr(instance, champ, valeur)
        instance.save()

        if identifiants is not None:
            instance.identifiants.all().delete()
            for identifiant in identifiants:
                IdentifiantPersonne.objects.create(personne=instance, **identifiant)

        nouvelles_valeurs = PersonneSerializer(instance, context=self.context).data
        HistoriquePersonne.objects.create(
            personne=instance,
            utilisateur=self.context["request"].user,
            action="MODIFICATION",
            anciennes_valeurs=anciennes_valeurs,
            nouvelles_valeurs=nouvelles_valeurs,
        )
        return instance

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        representation["doublons_potentiels"] = [
            personne.identifiant_interne
            for personne in self.creer_doublons(instance)
        ]
        return representation
