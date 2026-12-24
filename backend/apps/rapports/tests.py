from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.campagnes.models import Campagne
from apps.personnes.models import Personne
from apps.structures.models import Appartenance, Structure
from apps.types_cartes.models import TypeCarte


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

    def test_vue_centralisee_compte_effectifs_par_structure(self):
        utilisateur = get_user_model().objects.create_user(
            email="central@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(utilisateur)
        type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE_CENTRAL",
        )
        structure = Structure.objects.create(
            nom="Génie logiciel",
            code="GL_CENTRAL",
            type_structure=Structure.Type.FILIERE,
            type_carte=type_carte,
        )
        personne = Personne.objects.create(nom="Moussa", prenoms="Ali")
        Appartenance.objects.create(
            personne=personne,
            structure=structure,
            date_debut="2026-01-01",
        )
        campagne = Campagne.objects.create(
            nom="Campagne centralisée",
            type_carte=type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )

        reponse = self.client.get(
            reverse("vue-centralisee"),
            {"type_carte": type_carte.pk, "campagne": campagne.pk},
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        node = next(
            item for item in reponse.data["structures"] if item["id"] == structure.pk
        )
        self.assertEqual(node["nombre_personnes"], 1)

    def test_vue_centralisee_filtre_par_etat_et_recherche_de_structure(self):
        utilisateur = get_user_model().objects.create_user(
            email="central-filtre@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(utilisateur)
        type_carte = TypeCarte.objects.create(
            nom="Carte structure",
            code="CARTE_STRUCTURE_FILTRE",
        )
        structure = Structure.objects.create(
            nom="Département Nord",
            code="DEP_NORD",
            type_structure=Structure.Type.DEPARTEMENT,
            type_carte=type_carte,
        )
        personne = Personne.objects.create(nom="Ali", prenoms="Moussa")
        Appartenance.objects.create(
            personne=personne,
            structure=structure,
            date_debut="2026-01-01",
        )
        campagne = Campagne.objects.create(
            nom="Collecte nord",
            type_carte=type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        from apps.demandes.models import DemandeCarte

        DemandeCarte.objects.create(
            personne=personne,
            type_carte=type_carte,
            campagne=campagne,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            statut=DemandeCarte.Statut.A_CORRIGER,
        )

        response = self.client.get(
            reverse("vue-centralisee"),
            {
                "type_carte": type_carte.pk,
                "campagne": campagne.pk,
                "statut": DemandeCarte.Statut.A_CORRIGER,
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["structures"][0]["nombre_a_corriger"], 1)
        invalid = self.client.get(
            reverse("vue-centralisee"),
            {"statut": "INCONNU"},
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

    def test_rapport_telecharge_en_pdf_et_excel(self):
        administrateur = get_user_model().objects.create_user(
            email="rapport-export@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        self.client.force_authenticate(administrateur)

        for format_fichier, signature in (("pdf", b"%PDF"), ("xlsx", b"PK")):
            with self.subTest(format=format_fichier):
                response = self.client.get(
                    reverse("rapport-export"),
                    {"format": format_fichier, "date_debut": "2026-01-01"},
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertTrue(response.content.startswith(signature))

        agent = get_user_model().objects.create_user(
            email="rapport-agent@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.AGENT,
        )
        self.client.force_authenticate(agent)
        forbidden = self.client.get(reverse("rapport-export"), {"format": "pdf"})
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)
