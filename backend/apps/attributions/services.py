
from django.db import transaction

from .models import Attribution, HistoriqueAttribution


@transaction.atomic
def changer_statut_attribution(
    attribution,
    nouveau_statut,
    utilisateur,
    motif="",
):
    """
    Modifie le statut d'une attribution et enregistre
    automatiquement le changement dans son historique.
    """

    attribution = Attribution.objects.select_for_update().get(
        pk=attribution.pk
    )

    ancien_statut = attribution.statut

    if ancien_statut == nouveau_statut:
        return attribution

    attribution.statut = nouveau_statut
    attribution.save(update_fields=("statut", "modifie_le"))

    HistoriqueAttribution.objects.create(
        attribution=attribution,
        utilisateur=utilisateur,
        ancien_statut=ancien_statut,
        nouveau_statut=nouveau_statut,
        motif=motif,
    )

    return attribution
