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
