
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.personnes.models import Personne
from apps.campagnes.models import Campagne
from apps.types_cartes.models import ChampCarte, TypeCarte
from .models import DemandeCarte


class DemandesCartesApiTests(APITestCase):

    def setUp(self):
        utilisateur_modele = get_user_model()

        self.admin = utilisateur_modele.objects.create_user(
            email="admin.demandes@example.com",
            password="MotDePasseTresSolide!2026",
            role=utilisateur_modele.Role.ADMIN,
        )

        self.client.force_authenticate(self.admin)

        self.personne = Personne.objects.create(
            nom="Oumar",
            prenoms="Brahim",
        )

        self.type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )

    def test_creer_demande(self):
        ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Matricule étudiant",
            code="matricule",
            type_champ=ChampCarte.TypeChamp.MATRICULE,
            obligatoire=True,
        )

        reponse = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "origine": "AGENT",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {
                    "matricule": "ETU-001"
                },
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_201_CREATED,
        )
        self.assertTrue(
            reponse.data["reference"].startswith("DEM-")
        )
        self.assertEqual(
            reponse.data["agent_responsable"],
            self.admin.pk,
        )

    def test_refuser_information_specifique_non_configuree(self):
        reponse = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "origine": "AGENT",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {
                    "matricule": "ETU-001"
                },
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertIn(
            "informations_specifiques",
            reponse.data,
        )

    def test_refuser_sans_motif(self):
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PERTE,
            agent_responsable=self.admin,
        )

        reponse = self.client.patch(
            reverse("demande-carte-detail", args=[demande.pk]),
            {"statut": "REFUSEE"},
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_refuser_avec_motif(self):
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PERTE,
            agent_responsable=self.admin,
        )

        reponse = self.client.patch(
            reverse("demande-carte-detail", args=[demande.pk]),
            {
                "statut": "REFUSEE",
                "motif_refus": "Photographie illisible",
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_200_OK,
        )

    def test_rechercher_demande_par_personne(self):
        DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.admin,
        )

        reponse = self.client.get(
            reverse("demande-carte-list"),
            {"recherche": "Brahim"},
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(reponse.data["count"], 1)

    def test_refuser_doublon_ordinaire_dans_une_campagne(self):
        campagne = Campagne.objects.create(
            nom="Campagne carte étudiante",
            type_carte=self.type_carte,
            date_debut="2026-01-10",
            date_fin="2026-03-10",
        )

        DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            campagne=campagne,
            origine=DemandeCarte.Origine.CAMPAGNE,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.admin,
        )

        reponse = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "campagne": campagne.pk,
                "origine": "ADMINISTRATEUR",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {},
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
 