from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework.test import APITestCase

from apps.campagnes.models import AffectationCampagne, Campagne
from apps.types_cartes.models import TypeCarte
from .models import JournalActivite


class JournalApiTests(APITestCase):
    def test_journalise_une_creation_api_et_identifie_acteur(self):
        utilisateur = get_user_model().objects.create_user(
            email="audit.agent@example.com",
            password="MotDePasseTresSolide!2026",
        )
        type_carte = TypeCarte.objects.create(
            nom="Carte audit",
            code="CARTE_AUDIT",
        )
        campagne = Campagne.objects.create(
            nom="Campagne audit",
            type_carte=type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        AffectationCampagne.objects.create(campagne=campagne, agent=utilisateur)
        jeton = AccessToken.for_user(utilisateur)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {jeton}")

        reponse = self.client.post(
            f"{reverse('personne-list')}?campagne={campagne.pk}",
            {"nom": "Ali", "prenoms": "Mina"},
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        entree = JournalActivite.objects.get(chemin="/api/personnes/")
        self.assertEqual(entree.utilisateur, utilisateur)
        self.assertEqual(entree.action, "POST")
        self.assertEqual(entree.code_reponse, status.HTTP_201_CREATED)

    def test_agent_ne_peut_pas_consulter_le_journal(self):
        utilisateur = get_user_model().objects.create_user(
            email="audit.simple@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(utilisateur)
        reponse = self.client.get(reverse("journal-list"))
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)
