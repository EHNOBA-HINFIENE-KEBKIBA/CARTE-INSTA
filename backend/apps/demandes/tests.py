from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte
from .models import DemandeCarte


class DemandesCartesApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.agent = utilisateur_modele.objects.create_user(
            email="agent.demandes@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.agent)
        self.personne = Personne.objects.create(
            nom="Oumar",
            prenoms="Brahim",
        )
        self.type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )

    def test_creer_demande(self):
        reponse = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "origine": "AGENT",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {"matricule": "ETU-001"},
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertTrue(reponse.data["reference"].startswith("DEM-"))
        self.assertEqual(reponse.data["agent_responsable"], self.agent.pk)

    def test_refuser_sans_motif(self):
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PERTE,
            agent_responsable=self.agent,
        )
        reponse = self.client.patch(
            reverse("demande-carte-detail", args=[demande.pk]),
            {"statut": "REFUSEE"},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_refuser_avec_motif(self):
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PERTE,
            agent_responsable=self.agent,
        )
        reponse = self.client.patch(
            reverse("demande-carte-detail", args=[demande.pk]),
            {
                "statut": "REFUSEE",
                "motif_refus": "Photographie illisible",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)

    def test_rechercher_demande_par_personne(self):
        DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.agent,
        )
        reponse = self.client.get(
            reverse("demande-carte-list"),
            {"recherche": "Brahim"},
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)
