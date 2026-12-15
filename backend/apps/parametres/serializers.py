from rest_framework import serializers

from .models import ParametreSysteme


class ParametreSystemeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ParametreSysteme
        fields = ("id", "cle", "valeur", "description", "modifie_par", "modifie_le")
        read_only_fields = ("id", "modifie_par", "modifie_le")

    def create(self, validated_data):
        validated_data["modifie_par"] = self.context["request"].user
        return super().create(validated_data)

    def update(self, instance, validated_data):
        validated_data["modifie_par"] = self.context["request"].user
        return super().update(instance, validated_data)
