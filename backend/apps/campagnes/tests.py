from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.types_cartes.models import TypeCarte
from .models import Campagne


class CampagnesApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.utilisateur = utilisateur_modele.objects.create_user(
            email="agent.campagnes@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.utilisateur)
        self.type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )

    def test_creer_campagne(self):
        reponse = self.client.post(
            reverse("campagne-list"),
            {
                "nom": "Campagne 2026",
                "type_carte": self.type_carte.pk,
                "date_debut": "2026-01-10",
                "date_fin": "2026-03-10",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            reponse.data["reference"].startswith("CAMP-")
        )

    def test_refuser_dates_incorrectes(self):
        reponse = self.client.post(
            reverse("campagne-list"),
            {
                "nom": "Campagne invalide",
                "type_carte": self.type_carte.pk,
                "date_debut": "2026-05-10",
                "date_fin": "2026-05-01",
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_filtrer_campagnes_actives(self):
        Campagne.objects.create(
            nom="Campagne active",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )

        reponse = self.client.get(
            reverse("campagne-list"),
            {"statut": "ACTIVE"},
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)

    def test_affecter_agent_a_campagne(self):
        campagne = Campagne.objects.create(
            nom="Campagne collecte",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )

        reponse = self.client.post(
            reverse("affectation-campagne-list"),
            {
                "campagne": campagne.pk,
                "agent": self.utilisateur.pk,
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)