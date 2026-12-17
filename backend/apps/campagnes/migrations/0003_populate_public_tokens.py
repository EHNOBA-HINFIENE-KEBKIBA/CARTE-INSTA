import uuid

from django.db import migrations, models


def populate_public_tokens(apps, schema_editor):
    campagne_model = apps.get_model("campagnes", "Campagne")
    for campagne in campagne_model.objects.filter(jeton_public__isnull=True).iterator():
        campagne.jeton_public = uuid.uuid4()
        campagne.save(update_fields=("jeton_public",))


class Migration(migrations.Migration):
    dependencies = [
        ("campagnes", "0002_campagne_annee_academique_and_more"),
    ]

    operations = [
        migrations.RunPython(
            populate_public_tokens,
            migrations.RunPython.noop,
        ),
        migrations.AlterField(
            model_name="campagne",
            name="jeton_public",
            field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True),
        ),
    ]
