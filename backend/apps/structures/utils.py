from .models import Structure


def structure_et_descendants(identifiant):
    resultat = {identifiant}
    parents = {identifiant}

    while parents:
        enfants = set(
            Structure.objects.filter(
                structure_parente_id__in=parents,
                active=True,
            ).values_list("id", flat=True)
        )
        enfants -= resultat
        resultat.update(enfants)
        parents = enfants

    return resultat
