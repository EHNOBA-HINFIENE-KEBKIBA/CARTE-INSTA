from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte
from .models import Attribution


class AttributionsApiTests(APITestCase):
    def setUp(self):
        modele_utilisateur = get_user_model()
        self.agent = modele_utilisateur.objects.create_user(
            email="agent.attributions@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.agent)
        self.personne = Personne.objects.create(nom="Idriss", prenoms="Dina")
        self.type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )

    def creer_demande_validee(self):
        return DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.agent,
            statut=DemandeCarte.Statut.VALIDEE,
        )

    def test_creer_attribution_depuis_demande_validee(self):
        demande = self.creer_demande_validee()
        reponse = self.client.post(
            reverse("attribution-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "demande_origine": demande.pk,
                "date_debut_validite": "2026-01-01",
                "date_fin_validite": "2026-12-31",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertTrue(reponse.data["reference"].startswith("ATR-"))

    def test_refuser_attribution_depuis_demande_non_validee(self):
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.agent,
        )
        reponse = self.client.post(
            reverse("attribution-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "demande_origine": demande.pk,
                "date_debut_validite": "2026-01-01",
                "date_fin_validite": "2026-12-31",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_changement_statut_cree_historique(self):
        demande = self.creer_demande_validee()
        attribution = Attribution.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            demande_origine=demande,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
        )
        reponse = self.client.patch(
            reverse("attribution-detail", args=[attribution.pk]),
            {
                "statut": "ACTIVE",
                "motif_historique": "Carte validée et remise",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        attribution.refresh_from_db()
        self.assertEqual(attribution.historique.count(), 1)
