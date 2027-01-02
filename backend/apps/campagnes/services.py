from django.db.models import Q

from apps.structures.models import Structure


def structures_autorisees_pour_campagne(campagne):
    queryset = Structure.objects.filter(active=True).filter(
        Q(type_carte=campagne.type_carte)
        | Q(type_carte__isnull=True)
    )
    autorises = set(
        campagne.elements_structure_autorises.values_list("structure_id", flat=True)
    )
    if not autorises:
        return queryset

    all_structures = list(queryset.values("id", "structure_parente"))
    while True:
        descendants = {
            structure["id"]
            for structure in all_structures
            if structure["structure_parente"] in autorises
        }
        nouveaux = descendants - autorises
        if not nouveaux:
            break
        autorises.update(nouveaux)

    return queryset.filter(pk__in=autorises)
