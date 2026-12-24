from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import TypeCarte


class TypesCartesApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.utilisateur = utilisateur_modele.objects.create_user(
            email="agent.types-cartes@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.utilisateur)

    def test_creer_type_carte_avec_champs_dynamiques(self):
        reponse = self.client.post(
            reverse("type-carte-list"),
            {
                "nom": "Carte étudiante",
                "code": "CARTE_ETUDIANTE",
                "photographie_obligatoire": True,
                "duree_validite_jours": 365,
                "champs": [
                    {
                        "libelle": "Matricule",
                        "code": "matricule",
                        "type_champ": "TEXTE",
                        "obligatoire": True,
                        "longueur_maximale": 50,
                        "ordre_affichage": 1,
                    },
                    {
                        "libelle": "Promotion",
                        "code": "promotion",
                        "type_champ": "LISTE",
                        "obligatoire": True,
                        "ordre_affichage": 2,
                        "options": ["2025", "2026", "2027"],
                    },
                ],
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.data["code"], "CARTE_ETUDIANTE")
        self.assertEqual(len(reponse.data["champs"]), 2)

    def test_recherche_type_carte(self):
        TypeCarte.objects.create(
            nom="Carte du personnel",
            code="CARTE_PERSONNEL",
        )

        reponse = self.client.get(
            reverse("type-carte-list"),
            {"recherche": "personnel"},
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)

    def test_liste_de_choix_sans_options_refusee(self):
        reponse = self.client.post(
            reverse("type-carte-list"),
            {
                "nom": "Carte temporaire",
                "code": "CARTE_TEMPORAIRE",
                "champs": [
                    {
                        "libelle": "Direction",
                        "code": "direction",
                        "type_champ": "LISTE",
                        "obligatoire": True,
                        "options": [],
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_desactiver_type_carte(self):
        type_carte = TypeCarte.objects.create(
            nom="Carte de club",
            code="CARTE_CLUB",
        )

        reponse = self.client.patch(
            reverse("type-carte-detail", args=[type_carte.pk]),
            {"actif": False},
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)

        type_carte.refresh_from_db()
        self.assertFalse(type_carte.actif)

    def test_categorie_et_champs_de_choix(self):
        reponse = self.client.post(
            reverse("type-carte-list"),
            {
                "nom": "Carte de club",
                "code": "CARTE_CLUB_V2",
                "categorie": "CLUB",
                "champs": [
                    {
                        "libelle": "Fonction",
                        "code": "fonction",
                        "type_champ": "CHOIX_UNIQUE",
                        "obligatoire": True,
                        "options": ["Président", "Secrétaire", "Membre"],
                    },
                    {
                        "libelle": "Compétences",
                        "code": "competences",
                        "type_champ": "CHOIX_MULTIPLE",
                        "options": ["Communication", "Technique"],
                    },
                ],
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.data["categorie"], "CLUB")
        self.assertEqual(reponse.data["configuration_version"], 1)

    def test_configurer_champs_structure_departements_et_filieres(self):
        response = self.client.post(
            reverse("type-carte-list"),
            {
                "nom": "Carte étudiante avec structures",
                "code": "CARTE_ETUDIANTE_STRUCTURE",
                "champs": [
                    {
                        "libelle": "Département",
                        "code": "departement",
                        "type_champ": "STRUCTURE",
                        "type_structure": "DEPARTEMENT",
                        "obligatoire": True,
                    },
                    {
                        "libelle": "Filière",
                        "code": "filiere",
                        "type_champ": "STRUCTURE",
                        "type_structure": "FILIERE",
                        "obligatoire": True,
                        "ordre_affichage": 2,
                    },
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(
            [field["type_structure"] for field in response.data["champs"]],
            ["DEPARTEMENT", "FILIERE"],
        )