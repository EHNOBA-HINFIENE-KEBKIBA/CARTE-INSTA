
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.attributions.models import Attribution, HistoriqueAttribution
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte

from .models import Delivrance


class DelivranceApiTests(APITestCase):

    def setUp(self):
        modele = get_user_model()

        self.agent = modele.objects.create_user(
            email="delivrance@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.AGENT_DELIVRANCE,
        )

        self.client.force_authenticate(self.agent)

        personne = Personne.objects.create(
            nom="Djarma",
            prenoms="Mina",
        )

        type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )

        demande = DemandeCarte.objects.create(
            personne=personne,
            type_carte=type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.agent,
            statut=DemandeCarte.Statut.VALIDEE,
        )

        self.attribution = Attribution.objects.create(
            personne=personne,
            type_carte=type_carte,
            demande_origine=demande,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
            statut=Attribution.Statut.PRETE_DELIVRANCE,
        )

    def test_refuser_delivrance_sans_identification(self):
        reponse = self.client.post(
            reverse("delivrance-list"),
            {
                "attribution": self.attribution.pk,
                "beneficiaire_identifie": False,
                "statut": Delivrance.Statut.DELIVREE,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
            reponse.data,
        )

        self.attribution.refresh_from_db()

        self.assertEqual(
            self.attribution.statut,
            Attribution.Statut.PRETE_DELIVRANCE,
        )

    def test_enregistrer_delivrance(self):
        reponse = self.client.post(
            reverse("delivrance-list"),
            {
                "attribution": self.attribution.pk,
                "beneficiaire_identifie": True,
                "statut": Delivrance.Statut.DELIVREE,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_201_CREATED,
            reponse.data,
        )

        self.assertEqual(
            reponse.data["agent"],
            self.agent.pk,
        )

        self.attribution.refresh_from_db()

        self.assertEqual(
            self.attribution.statut,
            Attribution.Statut.ACTIVE,
        )

        historique = HistoriqueAttribution.objects.filter(
            attribution=self.attribution,
            nouveau_statut=Attribution.Statut.ACTIVE,
        )

        self.assertEqual(historique.count(), 1)

        entree = historique.first()

        self.assertEqual(
            entree.ancien_statut,
            Attribution.Statut.PRETE_DELIVRANCE,
        )

        self.assertEqual(entree.utilisateur, self.agent)

    def test_empecher_deux_delivrances_reussies(self):
        donnees = {
            "attribution": self.attribution.pk,
            "beneficiaire_identifie": True,
            "statut": Delivrance.Statut.DELIVREE,
        }

        premiere = self.client.post(
            reverse("delivrance-list"),
            donnees,
            format="json",
        )

        seconde = self.client.post(
            reverse("delivrance-list"),
            donnees,
            format="json",
        )

        self.assertEqual(
            premiere.status_code,
            status.HTTP_201_CREATED,
            premiere.data,
        )

        self.assertEqual(
            seconde.status_code,
            status.HTTP_400_BAD_REQUEST,
            seconde.data,
        )

        self.assertEqual(
            Delivrance.objects.filter(
                attribution=self.attribution,
                statut=Delivrance.Statut.DELIVREE,
            ).count(),
            1,
        )

        self.assertEqual(
            HistoriqueAttribution.objects.filter(
                attribution=self.attribution,
                nouveau_statut=Attribution.Statut.ACTIVE,
            ).count(),
            1,
        )

    def test_delivrance_refusee_ne_active_pas_la_carte(self):
        reponse = self.client.post(
            reverse("delivrance-list"),
            {
                "attribution": self.attribution.pk,
                "beneficiaire_identifie": False,
                "statut": Delivrance.Statut.REFUSEE,
                "observation": "Le bénéficiaire n'a pas accepté la remise.",
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_201_CREATED,
            reponse.data,
        )

        self.attribution.refresh_from_db()

        self.assertEqual(
            self.attribution.statut,
            Attribution.Statut.PRETE_DELIVRANCE,
        )

        self.assertFalse(
            HistoriqueAttribution.objects.filter(
                attribution=self.attribution,
                nouveau_statut=Attribution.Statut.ACTIVE,
            ).exists()
        )
