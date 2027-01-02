from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.campagnes.models import AffectationCampagne, Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte
from .models import FichierLie


class FichiersApiTests(APITestCase):
    def setUp(self):
        self.utilisateur = get_user_model().objects.create_user(
            email="fichiers@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        self.client.force_authenticate(self.utilisateur)
        self.personne = Personne.objects.create(nom="Khadija", prenoms="Amina")
        self.agent = get_user_model().objects.create_user(
            email="agent.fichiers@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.AGENT,
        )
        self.type_carte = TypeCarte.objects.create(
            nom="Carte fichiers",
            code="CARTE_FICHIERS",
        )
        self.campagne = Campagne.objects.create(
            nom="Campagne fichiers",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        AffectationCampagne.objects.create(
            campagne=self.campagne,
            agent=self.agent,
        )

    def test_refuser_extension_non_autorisee(self):
        fichier = SimpleUploadedFile("script.exe", b"contenu")
        reponse = self.client.post(
            reverse("fichier-list"),
            {
                "personne": self.personne.pk,
                "type_fichier": "JUSTIFICATIF",
                "libelle": "Fichier interdit",
                "fichier": fichier,
            },
            format="multipart",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_refuser_photographie_sans_personne(self):
        fichier = SimpleUploadedFile("photo.jpg", b"contenu")
        reponse = self.client.post(
            reverse("fichier-list"),
            {
                "type_fichier": "PHOTOGRAPHIE",
                "libelle": "Photo",
                "fichier": fichier,
            },
            format="multipart",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_agent_ne_peut_pas_creer_ou_lire_un_fichier_hors_perimetre(self):
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            campagne=self.campagne,
            origine=DemandeCarte.Origine.CAMPAGNE,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
        )
        fichier_autorise = FichierLie.objects.create(
            personne=self.personne,
            type_fichier=FichierLie.TypeFichier.JUSTIFICATIF,
            libelle="Document accessible",
            fichier="fichiers/document.pdf",
            ajoute_par=self.utilisateur,
        )
        personne_hors_perimetre = Personne.objects.create(
            nom="Hors",
            prenoms="Campagne",
        )
        fichier_interdit = FichierLie.objects.create(
            personne=personne_hors_perimetre,
            type_fichier=FichierLie.TypeFichier.JUSTIFICATIF,
            libelle="Document privé",
            fichier="fichiers/prive.pdf",
            ajoute_par=self.utilisateur,
        )
        fichier_demande = FichierLie.objects.create(
            demande=demande,
            type_fichier=FichierLie.TypeFichier.JUSTIFICATIF,
            libelle="Document de demande",
            fichier="fichiers/demande.pdf",
            ajoute_par=self.utilisateur,
        )
        self.client.force_authenticate(self.agent)

        self.assertEqual(
            self.client.get(
                reverse("fichier-detail", args=[fichier_autorise.pk])
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(
                reverse("fichier-detail", args=[fichier_demande.pk])
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(
                reverse("fichier-detail", args=[fichier_interdit.pk])
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.get(reverse("fichier-list")).data["count"],
            2,
        )
        upload = SimpleUploadedFile("preuve.pdf", b"contenu")
        reponse = self.client.post(
            reverse("fichier-list"),
            {
                "personne": self.personne.pk,
                "type_fichier": "JUSTIFICATIF",
                "libelle": "Upload agent",
                "fichier": upload,
            },
            format="multipart",
        )
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)
