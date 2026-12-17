import re

from django.db import migrations


INTERNAL_ID = re.compile(r"^PER-\d{4}-\d{5}$")


def normaliser_identifiants(apps, schema_editor):
    Personne = apps.get_model("personnes", "Personne")
    next_numbers = {}

    for personne in Personne.objects.all().order_by("cree_le", "pk"):
        year = personne.cree_le.year
        if INTERNAL_ID.match(personne.identifiant_interne or ""):
            continue
        next_numbers.setdefault(year, 1)
        while Personne.objects.filter(
            identifiant_interne=f"PER-{year}-{next_numbers[year]:05d}"
        ).exists():
            next_numbers[year] += 1
        personne.identifiant_interne = f"PER-{year}-{next_numbers[year]:05d}"
        personne.save(update_fields=("identifiant_interne",))
        next_numbers[year] += 1


def annuler_normalisation(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("personnes", "0002_personne_ville_residence"),
    ]

    operations = [
        migrations.RunPython(normaliser_identifiants, annuler_normalisation),
    ]
