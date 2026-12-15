from io import BytesIO

from django.contrib.auth import get_user_model
from django.urls import reverse
from openpyxl import Workbook
from rest_framework import status
from rest_framework.test import APITestCase


class ImportationPersonnesApiTests(APITestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_user(
            email="admin.imports@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        self.client.force_authenticate(self.admin)

    @staticmethod
    def creer_classeur(lignes):
        classeur = Workbook()
        feuille = classeur.active
        feuille.append(
            ("nom", "prenoms", "date_naissance", "matricule_etudiant")
        )
        for ligne in lignes:
            feuille.append(ligne)
        contenu = BytesIO()
        classeur.save(contenu)
        return contenu.getvalue()

    def test_import_avec_apercu_puis_confirmation(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        fichier = SimpleUploadedFile(
            "personnes.xlsx",
            self.creer_classeur([("Ali", "Mina", "2000-01-02", "ETU-001")]),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        apercu = self.client.post(
            reverse("apercu-importation-personnes"),
            {"fichier": fichier},
            format="multipart",
        )
        self.assertEqual(apercu.status_code, status.HTTP_201_CREATED)
        self.assertTrue(apercu.data["confirmation_possible"])

        confirmation = self.client.post(
            reverse(
                "confirmer-importation-personnes",
                args=[apercu.data["id"]],
            ),
            {},
            format="json",
        )
        self.assertEqual(confirmation.status_code, status.HTTP_200_OK)
        self.assertEqual(confirmation.data["personnes_creees"], 1)

    def test_refuser_importation_avec_nom_manquant(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        fichier = SimpleUploadedFile(
            "personnes.xlsx",
            self.creer_classeur([("", "Mina", "", "")]),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        apercu = self.client.post(
            reverse("apercu-importation-personnes"),
            {"fichier": fichier},
            format="multipart",
        )
        self.assertEqual(apercu.status_code, status.HTTP_201_CREATED)
        self.assertFalse(apercu.data["confirmation_possible"])
