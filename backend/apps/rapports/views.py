from datetime import date

from django.db.models import Count
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attributions.models import Attribution
from apps.campagnes.models import Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.structures.models import Appartenance, Structure
from apps.types_cartes.models import TypeCarte


class TableauDeBordView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        demandes = DemandeCarte.objects.all()
        campagnes = Campagne.objects.all()
        campagne_id = request.query_params.get("campagne")
        type_carte_id = request.query_params.get("type_carte")
        statut = request.query_params.get("statut")
        source = request.query_params.get("source")
        agent_id = request.query_params.get("agent")
        structure_id = request.query_params.get("structure")
        date_debut = request.query_params.get("date_debut")
        date_fin = request.query_params.get("date_fin")
        identifiers = {
            "campagne": campagne_id,
            "type_carte": type_carte_id,
            "agent": agent_id,
            "structure": structure_id,
        }
        for field, value in identifiers.items():
            if value and (not value.isdigit() or int(value) < 1):
                raise ValidationError({field: "Un identifiant positif est attendu."})
        if statut and statut not in DemandeCarte.Statut.values:
            raise ValidationError({"statut": "Statut de recensement invalide."})
        if source and source not in DemandeCarte.SourceCollecte.values:
            raise ValidationError({"source": "Source de collecte invalide."})
        for field, value in (("date_debut", date_debut), ("date_fin", date_fin)):
            if value:
                try:
                    date.fromisoformat(value)
                except ValueError as erreur:
                    raise ValidationError({
                        field: "Une date au format AAAA-MM-JJ est attendue."
                    }) from erreur
        if date_debut and date_fin and date_fin < date_debut:
            raise ValidationError({
                "date_fin": "La date de fin ne peut pas précéder la date de début."
            })
        filtre_actif = any((
            campagne_id,
            type_carte_id,
            statut,
            source,
            agent_id,
            structure_id,
            date_debut,
            date_fin,
        ))

        if campagne_id:
            demandes = demandes.filter(campagne_id=campagne_id)
        if type_carte_id:
            demandes = demandes.filter(type_carte_id=type_carte_id)
        if statut:
            demandes = demandes.filter(statut=statut)
        if source:
            demandes = demandes.filter(source_collecte=source)
        if agent_id:
            demandes = demandes.filter(agent_responsable_id=agent_id)
        if structure_id:
            demandes = demandes.filter(
                personne__appartenances__structure_id=structure_id
            ).distinct()
        if date_debut:
            demandes = demandes.filter(date_demande__gte=date_debut)
        if date_fin:
            demandes = demandes.filter(date_demande__lte=date_fin)

        demandes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in demandes.values("statut").annotate(
                nombre=Count("id")
            )
        }
        cartes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in Attribution.objects.values("statut").annotate(
                nombre=Count("id")
            )
        }
        campagnes_filtrees = Campagne.objects.all()
        if campagne_id:
            campagnes_filtrees = campagnes_filtrees.filter(pk=campagne_id)
        if type_carte_id:
            campagnes_filtrees = campagnes_filtrees.filter(type_carte_id=type_carte_id)
        campagnes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in campagnes_filtrees.values("statut").annotate(
                nombre=Count("id")
            )
        }
        par_campagne = list(
            demandes.values("campagne_id", "campagne__nom")
            .annotate(nombre=Count("id"))
            .order_by("campagne__nom")
        )
        par_type_carte = list(
            demandes.values("type_carte_id", "type_carte__nom")
            .annotate(nombre=Count("id"))
            .order_by("type_carte__nom")
        )
        par_source = list(
            demandes.values("source_collecte")
            .annotate(nombre=Count("id"))
            .order_by("source_collecte")
        )
        par_jour = list(
            demandes.values("date_demande")
            .annotate(nombre=Count("id"))
            .order_by("date_demande")
        )
        return Response({
            "total_personnes": (
                demandes.values("personne_id").distinct().count()
                if filtre_actif
                else Personne.objects.count()
            ),
            "total_demandes": demandes.count(),
            "demandes_par_statut": demandes_par_statut,
            "total_attributions": Attribution.objects.count(),
            "attributions_par_statut": cartes_par_statut,
            "campagnes_par_statut": campagnes_par_statut,
            "recensements_par_campagne": par_campagne,
            "recensements_par_type_carte": par_type_carte,
            "recensements_par_source": par_source,
            "evolution_journaliere": par_jour,
        })


class VueCentraliseeView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        type_carte_id = request.query_params.get("type_carte")
        campagne_id = request.query_params.get("campagne")

        structures = Structure.objects.filter(active=True)
        if type_carte_id:
            structures = structures.filter(
                type_carte_id=type_carte_id
            )
        if campagne_id:
            campagne = Campagne.objects.filter(pk=campagne_id).first()
            if campagne:
                autorises = list(
                    campagne.elements_structure_autorises.values_list(
                        "structure_id",
                        flat=True,
                    )
                )
                if autorises:
                    structures = structures.filter(pk__in=autorises)

        demandes = DemandeCarte.objects.all()
        if campagne_id:
            demandes = demandes.filter(campagne_id=campagne_id)
        if type_carte_id:
            demandes = demandes.filter(type_carte_id=type_carte_id)

        nodes = []
        for structure in structures.select_related("structure_parente").order_by("nom"):
            descendants = set()
            pending = [structure.pk]
            while pending:
                parent_id = pending.pop()
                if parent_id in descendants:
                    continue
                descendants.add(parent_id)
                pending.extend(
                    Structure.objects.filter(
                        structure_parente_id=parent_id,
                        active=True,
                    ).values_list("id", flat=True)
                )

            personne_ids = list(
                Appartenance.objects.filter(
                    structure_id__in=descendants,
                    active=True,
                ).values_list("personne_id", flat=True)
            )
            recensements = demandes.filter(personne_id__in=personne_ids)
            nodes.append({
                "id": structure.pk,
                "nom": structure.nom,
                "code": structure.code,
                "type_structure": structure.type_structure,
                "structure_parente": structure.structure_parente_id,
                "nombre_personnes": len(set(personne_ids)),
                "nombre_recensements": recensements.count(),
                "nombre_valides": recensements.filter(
                    statut__in=(
                        DemandeCarte.Statut.VALIDEE,
                        DemandeCarte.Statut.CONVERTIE,
                    )
                ).count(),
                "nombre_attente": recensements.filter(
                    statut__in=(
                        DemandeCarte.Statut.SOUMISE,
                        DemandeCarte.Statut.EN_ATTENTE_CONTROLE,
                        DemandeCarte.Statut.CONTROLEE,
                        DemandeCarte.Statut.EN_ATTENTE_VALIDATION,
                    )
                ).count(),
                "nombre_a_corriger": recensements.filter(
                    statut=DemandeCarte.Statut.A_CORRIGER
                ).count(),
            })

        return Response({
            "type_carte": int(type_carte_id) if type_carte_id else None,
            "campagne": int(campagne_id) if campagne_id else None,
            "structures": nodes,
        })
