from django.utils import timezone
from rest_framework import serializers

from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = (
            "id",
            "titre",
            "message",
            "lien",
            "lue",
            "cree_le",
            "lue_le",
        )
        read_only_fields = ("id", "titre", "message", "lien", "cree_le", "lue_le")

    def update(self, instance, validated_data):
        if validated_data.get("lue") and not instance.lue:
            validated_data["lue_le"] = timezone.now()
        return super().update(instance, validated_data)
