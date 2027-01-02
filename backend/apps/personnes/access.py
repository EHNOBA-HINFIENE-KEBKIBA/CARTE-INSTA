from django.db.models import BigIntegerField, Exists, OuterRef, Q
from django.db.models.fields.json import KeyTextTransform
from django.db.models.functions import Cast

from apps.campagnes.models import Campagne
from apps.collecte.models import OperationSynchronisation
from .models import Personne


def campagne_affectee_pour_requete(request):
    valeur = request.query_params.get("campagne")
    if not valeur or not valeur.isdigit() or int(valeur) < 1:
        return None
    return Campagne.objects.filter(
        pk=int(valeur),
        affectations__agent=request.user,
    ).first()


def personnes_accessibles_par_agent(agent, campagne):
    campagnes = Campagne.objects.filter(affectations__agent=agent)
    if campagne is not None:
        campagnes = campagnes.filter(pk=campagne.pk)

    operations_personne = (
        OperationSynchronisation.objects.filter(
            campagne__in=campagnes,
            type_operation=OperationSynchronisation.TypeOperation.PERSONNE,
            statut=OperationSynchronisation.Statut.TRAITEE,
        )
        .annotate(
            personne_id_resultat=Cast(
                KeyTextTransform("id", "resultat_serveur"),
                BigIntegerField(),
            )
        )
        .filter(personne_id_resultat=OuterRef("pk"))
    )
    return Personne.objects.filter(
        Q(demandes_cartes__campagne__in=campagnes)
        | Q(campagnes_associees__campagne__in=campagnes)
        | Exists(operations_personne)
    ).distinct()
