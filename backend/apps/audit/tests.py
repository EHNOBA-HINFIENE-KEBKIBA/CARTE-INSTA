from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework.test import APITestCase

from .models import JournalActivite


class JournalApiTests(APITestCase):
    def test_journalise_une_creation_api_et_identifie_acteur(self):
        utilisateur = get_user_model().objects.create_user(
            email="audit.agent@example.com",
            password="MotDePasseTresSolide!2026",
        )
        jeton = AccessToken.for_user(utilisateur)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {jeton}")

        reponse = self.client.post(
            reverse("personne-list"),
            {"nom": "Ali", "prenoms": "Mina"},
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        entree = JournalActivite.objects.get(chemin="/api/personnes/")
        self.assertEqual(entree.utilisateur, utilisateur)
        self.assertEqual(entree.action, "POST")
        self.assertEqual(entree.code_reponse, status.HTTP_201_CREATED)

    def test_agent_ne_peut_pas_consulter_le_journal(self):
        utilisateur = get_user_model().objects.create_user(
            email="audit.simple@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(utilisateur)
        reponse = self.client.get(reverse("journal-list"))
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)
