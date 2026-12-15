from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase


class ExportsApiTests(APITestCase):
    def test_agent_ne_peut_pas_exporter(self):
        agent = get_user_model().objects.create_user(
            email="agent.exports@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(agent)
        reponse = self.client.get(reverse("export-attributions-csv"))
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)

    def test_administrateur_peut_exporter_csv(self):
        administrateur = get_user_model().objects.create_user(
            email="admin.exports@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        self.client.force_authenticate(administrateur)
        reponse = self.client.get(reverse("export-attributions-csv"))
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", reponse["Content-Type"])

    def test_formats_excel_pdf_et_zip_sont_generes(self):
        administrateur = get_user_model().objects.create_user(
            email="formats.exports@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        self.client.force_authenticate(administrateur)

        for format_fichier, signature in (
            ("xlsx", b"PK"),
            ("pdf", b"%PDF"),
            ("zip", b"PK"),
        ):
            with self.subTest(format=format_fichier):
                reponse = self.client.get(
                    reverse("export-attributions"),
                    {"format": format_fichier},
                )
                self.assertEqual(reponse.status_code, status.HTTP_200_OK)
                self.assertTrue(reponse.content.startswith(signature))

    def test_format_inconnu_est_refuse(self):
        administrateur = get_user_model().objects.create_user(
            email="format-invalide@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        self.client.force_authenticate(administrateur)
        reponse = self.client.get(
            reverse("export-attributions"),
            {"format": "doc"},
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)
