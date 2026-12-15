from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import ParametreSysteme


class ParametresApiTests(APITestCase):
    def test_agent_peut_lire_mais_pas_modifier(self):
        agent = get_user_model().objects.create_user(
            email="agent.parametres@example.com",
            password="MotDePasseTresSolide!2026",
        )
        parametre = ParametreSysteme.objects.create(
            cle="langue",
            valeur="fr",
            description="Langue initiale",
        )
        self.client.force_authenticate(agent)
        url = reverse("parametre-detail", args=[parametre.pk])
        lecture = self.client.get(url)
        modification = self.client.patch(
            url,
            {"valeur": "en"},
            format="json",
        )
        self.assertEqual(lecture.status_code, status.HTTP_200_OK)
        self.assertEqual(modification.status_code, status.HTTP_403_FORBIDDEN)

    def test_super_admin_peut_modifier(self):
        admin = get_user_model().objects.create_superuser(
            email="root.parametres@example.com",
            password="MotDePasseTresSolide!2026",
        )
        parametre = ParametreSysteme.objects.create(cle="langue", valeur="fr")
        self.client.force_authenticate(admin)
        reponse = self.client.patch(
            reverse("parametre-detail", args=[parametre.pk]),
            {"valeur": "ar"},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
