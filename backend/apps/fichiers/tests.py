from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.personnes.models import Personne


class FichiersApiTests(APITestCase):
    def setUp(self):
        self.utilisateur = get_user_model().objects.create_user(
            email="fichiers@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.utilisateur)
        self.personne = Personne.objects.create(nom="Khadija", prenoms="Amina")

    def test_refuser_extension_non_autorisee(self):
        fichier = SimpleUploadedFile("script.exe", b"contenu")
        reponse = self.client.post(
            reverse("fichier-list"),
            {
                "personne": self.personne.pk,
                "type_fichier": "JUSTIFICATIF",
                "libelle": "Fichier interdit",
                "fichier": fichier,
            },
            format="multipart",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_refuser_photographie_sans_personne(self):
        fichier = SimpleUploadedFile("photo.jpg", b"contenu")
        reponse = self.client.post(
            reverse("fichier-list"),
            {
                "type_fichier": "PHOTOGRAPHIE",
                "libelle": "Photo",
                "fichier": fichier,
            },
            format="multipart",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)
