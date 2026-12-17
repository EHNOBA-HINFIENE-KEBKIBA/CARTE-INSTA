from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Personne


class PersonnesApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.utilisateur = utilisateur_modele.objects.create_user(
            email="agent.personnes@example.com",
            password="MotDePasseTresSolide!2026",
            role=utilisateur_modele.Role.AGENT,
        )
        self.client.force_authenticate(self.utilisateur)

    def test_creer_personne_avec_identifiant_interne(self):
        reponse = self.client.post(
            reverse("personne-list"),
            {
                "nom": "Diallo",
                "prenoms": "Amina",
                "telephone": "23560000000",
                "identifiants": [
                    {
                        "type_identifiant": "MATRICULE_ETUDIANT",
                        "valeur": "ETU-2026-001",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertTrue(reponse.data["identifiant_interne"].startswith("PER-"))
        self.assertEqual(
            reponse.data["identifiants"][0]["valeur"],
            "ETU-2026-001",
        )
        personne = Personne.objects.get(pk=reponse.data["id"])
        self.assertEqual(personne.historique.count(), 1)
        self.assertRegex(
            personne.identifiant_interne,
            r"^PER-\d{4}-\d{5}$",
        )

    def test_recherche_personne(self):
        Personne.objects.create(nom="Moussa", prenoms="Fatime")

        reponse = self.client.get(
            reverse("personne-list"),
            {"recherche": "moussa"},
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)
        self.assertEqual(reponse.data["results"][0]["nom"], "Moussa")

    def test_doublon_potentiel_affiche_identifiant(self):
        premiere = Personne.objects.create(
            nom="Abakar",
            prenoms="Issa",
            date_naissance="2002-03-10",
        )
        deuxieme = Personne.objects.create(
            nom="Abakar",
            prenoms="Issa",
            date_naissance="2002-03-10",
        )

        reponse = self.client.get(
            reverse("personne-detail", args=[deuxieme.pk]),
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertIn(
            premiere.identifiant_interne,
            reponse.data["doublons_potentiels"],
        )

    def test_modification_cree_historique(self):
        personne = Personne.objects.create(nom="Adam", prenoms="Hissein")

        reponse = self.client.patch(
            reverse("personne-detail", args=[personne.pk]),
            {"telephone": "23590000000"},
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        personne.refresh_from_db()
        self.assertEqual(personne.telephone, "23590000000")
        self.assertEqual(personne.historique.count(), 1)
        historique = personne.historique.first()
        self.assertEqual(historique.action, "MODIFICATION")
