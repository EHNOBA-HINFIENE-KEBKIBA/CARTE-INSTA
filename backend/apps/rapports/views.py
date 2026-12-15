from django.db.models import Count
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attributions.models import Attribution
from apps.campagnes.models import Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne


class TableauDeBordView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        demandes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in DemandeCarte.objects.values("statut").annotate(
                nombre=Count("id")
            )
        }
        cartes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in Attribution.objects.values("statut").annotate(
                nombre=Count("id")
            )
        }
        campagnes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in Campagne.objects.values("statut").annotate(
                nombre=Count("id")
            )
        }
        return Response({
            "total_personnes": Personne.objects.count(),
            "total_demandes": DemandeCarte.objects.count(),
            "demandes_par_statut": demandes_par_statut,
            "total_attributions": Attribution.objects.count(),
            "attributions_par_statut": cartes_par_statut,
            "campagnes_par_statut": campagnes_par_statut,
        })
