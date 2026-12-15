from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase


class RapportsApiTests(APITestCase):
    def test_tableau_de_bord_authentifie(self):
        utilisateur = get_user_model().objects.create_user(
            email="rapport@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(utilisateur)
        reponse = self.client.get(reverse("tableau-de-bord"))
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertIn("total_personnes", reponse.data)
        self.assertIn("attributions_par_statut", reponse.data)
