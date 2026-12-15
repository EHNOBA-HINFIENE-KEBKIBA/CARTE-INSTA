from rest_framework import serializers

from .models import JournalActivite


class JournalActiviteSerializer(serializers.ModelSerializer):
    class Meta:
        model = JournalActivite
        fields = (
            "id",
            "utilisateur",
            "action",
            "chemin",
            "code_reponse",
            "adresse_ip",
            "cree_le",
        )
