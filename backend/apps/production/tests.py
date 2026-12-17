
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.attributions.models import Attribution, HistoriqueAttribution
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte

from .models import LotProduction, ElementProduction


class ProductionApiTests(APITestCase):

    def setUp(self):
        modele = get_user_model()

        self.utilisateur = modele.objects.create_user(
            email="production@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.RESPONSABLE_PRODUCTION,
        )

        self.client.force_authenticate(self.utilisateur)

        self.type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )

        self.personne = Personne.objects.create(
            nom="Ali",
            prenoms="Sarah",
        )

        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.utilisateur,
            statut=DemandeCarte.Statut.VALIDEE,
        )

        self.attribution = Attribution.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            demande_origine=demande,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
            statut=Attribution.Statut.PRETE_PRODUCTION,
        )

        self.lot = LotProduction.objects.create(
            type_carte=self.type_carte,
            responsable=self.utilisateur,
            nombre_cartes=1,
        )

    def creer_element(self):
        reponse = self.client.post(
            reverse("element-production-list"),
            {
                "lot": self.lot.pk,
                "attribution": self.attribution.pk,
                "statut": ElementProduction.Statut.A_PRODUIRE,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_201_CREATED,
            reponse.data,
        )

        return reponse.data["id"]

    def test_creer_lot_production(self):
        reponse = self.client.post(
            reverse("lot-production-list"),
            {
                "type_carte": self.type_carte.pk,
                "nombre_cartes": 1,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_201_CREATED,
            reponse.data,
        )

        self.assertTrue(reponse.data["reference"].startswith("LOT-"))

        self.assertEqual(
            reponse.data["responsable"],
            self.utilisateur.pk,
        )

    def test_defectuosite_sans_motif_refusee(self):
        reponse = self.client.post(
            reverse("element-production-list"),
            {
                "lot": self.lot.pk,
                "attribution": self.attribution.pk,
                "statut": ElementProduction.Statut.DEFECTUEUX,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
            reponse.data,
        )

    def test_demarrage_production_change_statut_attribution(self):
        element_id = self.creer_element()

        reponse = self.client.patch(
            reverse("element-production-detail", args=[element_id]),
            {
                "statut": ElementProduction.Statut.EN_PRODUCTION,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_200_OK,
            reponse.data,
        )

        self.attribution.refresh_from_db()

        self.assertEqual(
            self.attribution.statut,
            Attribution.Statut.EN_PRODUCTION,
        )

        historique = HistoriqueAttribution.objects.filter(
            attribution=self.attribution,
            nouveau_statut=Attribution.Statut.EN_PRODUCTION,
        )

        self.assertEqual(historique.count(), 1)

        entree = historique.first()

        self.assertEqual(
            entree.ancien_statut,
            Attribution.Statut.PRETE_PRODUCTION,
        )

        self.assertEqual(entree.utilisateur, self.utilisateur)

    def test_fin_production_rend_carte_prete_a_delivrer(self):
        element_id = self.creer_element()

        # Démarrage de la production.
        debut = self.client.patch(
            reverse("element-production-detail", args=[element_id]),
            {
                "statut": ElementProduction.Statut.EN_PRODUCTION,
            },
            format="json",
        )

        self.assertEqual(
            debut.status_code,
            status.HTTP_200_OK,
            debut.data,
        )

        # Fin de la production.
        fin = self.client.patch(
            reverse("element-production-detail", args=[element_id]),
            {
                "statut": ElementProduction.Statut.PRODUIT,
            },
            format="json",
        )

        self.assertEqual(
            fin.status_code,
            status.HTTP_200_OK,
            fin.data,
        )

        self.attribution.refresh_from_db()

        self.assertEqual(
            self.attribution.statut,
            Attribution.Statut.PRETE_DELIVRANCE,
        )

        historique = HistoriqueAttribution.objects.filter(
            attribution=self.attribution
        ).order_by("cree_le")

        self.assertEqual(historique.count(), 2)

        statuts = list(
            historique.values_list("nouveau_statut", flat=True)
        )

        self.assertEqual(
            statuts,
            [
                Attribution.Statut.EN_PRODUCTION,
                Attribution.Statut.PRETE_DELIVRANCE,
            ],
        )

    def test_carte_defectueuse_reste_en_production(self):
        element_id = self.creer_element()

        reponse = self.client.patch(
            reverse("element-production-detail", args=[element_id]),
            {
                "statut": ElementProduction.Statut.DEFECTUEUX,
                "motif_defectuosite": "Défaut constaté sur la carte.",
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_200_OK,
            reponse.data,
        )

        self.attribution.refresh_from_db()

        self.assertEqual(
            self.attribution.statut,
            Attribution.Statut.EN_PRODUCTION,
        )
