from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.attributions.models import Attribution
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte
from .models import LotProduction


class ProductionApiTests(APITestCase):
    def setUp(self):
        modele = get_user_model()
        self.utilisateur = modele.objects.create_user(
            email="production@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.utilisateur)
        self.type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )
        self.personne = Personne.objects.create(nom="Ali", prenoms="Sarah")
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.utilisateur,
            statut=DemandeCarte.Statut.VALIDEE,
        )
        self.attribution = Attribution.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            demande_origine=demande,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
            statut=Attribution.Statut.PRETE_PRODUCTION,
        )

    def test_creer_lot_production(self):
        reponse = self.client.post(
            reverse("lot-production-list"),
            {
                "type_carte": self.type_carte.pk,
                "nombre_cartes": 1,
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertTrue(reponse.data["reference"].startswith("LOT-"))
        self.assertEqual(reponse.data["responsable"], self.utilisateur.pk)

    def test_defectuosite_sans_motif_refusee(self):
        lot = LotProduction.objects.create(
            type_carte=self.type_carte,
            responsable=self.utilisateur,
            nombre_cartes=1,
        )
        reponse = self.client.post(
            reverse("element-production-list"),
            {
                "lot": lot.pk,
                "attribution": self.attribution.pk,
                "statut": "DEFECTUEUX",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)
