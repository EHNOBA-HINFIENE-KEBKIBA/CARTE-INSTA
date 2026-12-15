from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="account_status",
            field=models.CharField(
                choices=[
                    ("ACTIVE", "Actif"),
                    ("INACTIVE", "Inactif"),
                    ("SUSPENDED", "Suspendu"),
                    ("DISABLED", "Désactivé"),
                ],
                default="ACTIVE",
                max_length=20,
                verbose_name="Statut du compte",
            ),
        ),
        migrations.AlterField(
            model_name="user",
            name="role",
            field=models.CharField(
                choices=[
                    ("SUPER_ADMIN", "Super administrateur"),
                    ("ADMIN", "Administrateur"),
                    ("AGENT", "Agent de collecte"),
                    ("CONTROLEUR", "Contrôleur"),
                    ("RESPONSABLE_VALIDATION", "Responsable de validation"),
                    ("RESPONSABLE_PRODUCTION", "Responsable de production"),
                    ("AGENT_DELIVRANCE", "Agent de délivrance"),
                ],
                default="AGENT",
                max_length=30,
                verbose_name="Rôle",
            ),
        ),
    ]
