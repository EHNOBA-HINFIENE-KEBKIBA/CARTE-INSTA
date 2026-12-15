from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.attributions.models import Attribution
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte


class DelivranceApiTests(APITestCase):
    def setUp(self):
        modele = get_user_model()
        self.agent = modele.objects.create_user(
            email="delivrance@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.agent)
        personne = Personne.objects.create(nom="Djarma", prenoms="Mina")
        type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )
        demande = DemandeCarte.objects.create(
            personne=personne,
            type_carte=type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.agent,
            statut=DemandeCarte.Statut.VALIDEE,
        )
        self.attribution = Attribution.objects.create(
            personne=personne,
            type_carte=type_carte,
            demande_origine=demande,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
            statut=Attribution.Statut.PRODUITE,
        )

    def test_refuser_delivrance_sans_identification(self):
        reponse = self.client.post(
            reverse("delivrance-list"),
            {
                "attribution": self.attribution.pk,
                "beneficiaire_identifie": False,
                "statut": "DELIVREE",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_enregistrer_delivrance(self):
        reponse = self.client.post(
            reverse("delivrance-list"),
            {
                "attribution": self.attribution.pk,
                "beneficiaire_identifie": True,
                "statut": "DELIVREE",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.data["agent"], self.agent.pk)
        self.attribution.refresh_from_db()
        self.assertEqual(self.attribution.statut, Attribution.Statut.ACTIVE)

    def test_empecher_deux_delivrances_reussies(self):
        donnees = {
            "attribution": self.attribution.pk,
            "beneficiaire_identifie": True,
            "statut": "DELIVREE",
        }
        premiere = self.client.post(
            reverse("delivrance-list"),
            donnees,
            format="json",
        )
        seconde = self.client.post(
            reverse("delivrance-list"),
            donnees,
            format="json",
        )

        self.assertEqual(premiere.status_code, status.HTTP_201_CREATED)
        self.assertEqual(seconde.status_code, status.HTTP_400_BAD_REQUEST)
