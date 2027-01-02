from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.campagnes.models import AffectationCampagne, Campagne
from .models import TypeCarte


class TypesCartesApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.utilisateur = utilisateur_modele.objects.create_user(
            email="agent.types-cartes@example.com",
            password="MotDePasseTresSolide!2026",
            role=utilisateur_modele.Role.ADMIN,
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

    def test_agent_ne_modifie_pas_les_types_et_ne_voit_que_ses_campagnes(self):
        type_carte = TypeCarte.objects.create(
            nom="Carte autorisée",
            code="CARTE_AUTORISEE_AGENT",
        )
        autre_type = TypeCarte.objects.create(
            nom="Carte interdite",
            code="CARTE_INTERDITE_AGENT",
        )
        utilisateur_modele = get_user_model()
        agent = utilisateur_modele.objects.create_user(
            email="agent.types-limites@example.com",
            password="MotDePasseTresSolide!2026",
            role=utilisateur_modele.Role.AGENT,
        )
        campagne = Campagne.objects.create(
            nom="Campagne type de carte",
            type_carte=type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        AffectationCampagne.objects.create(campagne=campagne, agent=agent)
        self.client.force_authenticate(agent)

        response = self.client.get(reverse("type-carte-list"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {item["id"] for item in response.data["results"]},
            {type_carte.pk},
        )
        self.assertEqual(
            self.client.patch(
                reverse("type-carte-detail", args=[type_carte.pk]),
                {"nom": "Modification interdite"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(
                reverse("type-carte-detail", args=[autre_type.pk])
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )