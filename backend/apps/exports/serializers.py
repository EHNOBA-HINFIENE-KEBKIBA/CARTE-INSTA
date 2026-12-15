from rest_framework import serializers

from .models import EnregistrementExport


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
            "cree_le",
        )
        read_only_fields = fields
