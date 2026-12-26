
import csv
from io import StringIO

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.attributions.models import Attribution
from apps.campagnes.models import Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.structures.models import Appartenance, Structure
from apps.types_cartes.models import ChampCarte, TypeCarte
from .models import ProfilExport


class ExportsApiTests(APITestCase):
    def test_agent_ne_peut_pas_exporter(self):
        agent = get_user_model().objects.create_user(
            email="agent.exports@example.com",
            password="MotDePasseTresSolide!2026",
        )

        self.client.force_authenticate(agent)

        reponse = self.client.get(
            reverse("export-attributions-csv")
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_administrateur_peut_exporter_csv(self):
        modele = get_user_model()

        administrateur = modele.objects.create_user(
            email="admin.exports@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )

        self.client.force_authenticate(administrateur)

        reponse = self.client.get(
            reverse("export-attributions-csv")
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_200_OK,
            getattr(reponse, "data", None),
        )

        self.assertIn("text/csv", reponse["Content-Type"])

    def test_administrateur_peut_exporter_les_recensements_filtres(self):
        modele = get_user_model()
        admin = modele.objects.create_user(
            email="admin.recensements.exports@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )
        person = Personne.objects.create(nom="Diallo", prenoms="Amina")
        card_type = TypeCarte.objects.create(
            nom="Carte membre",
            code="CARTE_MEMBRE_EXPORT",
        )
        campaign = Campagne.objects.create(
            nom="Campagne export",
            type_carte=card_type,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        DemandeCarte.objects.create(
            personne=person,
            type_carte=card_type,
            campagne=campaign,
            origine=DemandeCarte.Origine.CAMPAGNE,
            source_collecte=DemandeCarte.SourceCollecte.WEB_PUBLIC,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=admin,
            statut=DemandeCarte.Statut.VALIDEE,
            date_demande="2026-06-15",
        )
        self.client.force_authenticate(admin)

        response = self.client.get(
            reverse("export-demandes-csv"),
            {
                "campagne": campaign.pk,
                "type_carte": card_type.pk,
                "statut": "VALIDEE",
                "source": "WEB_PUBLIC",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", response["Content-Type"])
        self.assertIn("Amina", response.content.decode("utf-8-sig"))
        self.assertIn("Diallo", response.content.decode("utf-8-sig"))

    def test_formats_excel_pdf_et_zip_sont_generes(self):
        modele = get_user_model()

        administrateur = modele.objects.create_user(
            email="formats.exports@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )

        self.client.force_authenticate(administrateur)

        for format_fichier, signature in (
            ("xlsx", b"PK"),
            ("pdf", b"%PDF"),
            ("zip", b"PK"),
        ):
            with self.subTest(format=format_fichier):
                reponse = self.client.get(
                    reverse("export-attributions"),
                    {"format": format_fichier},
                )

                self.assertEqual(
                    reponse.status_code,
                    status.HTTP_200_OK,
                )

                self.assertTrue(
                    reponse.content.startswith(signature)
                )

    def test_format_inconnu_est_refuse(self):
        modele = get_user_model()

        administrateur = modele.objects.create_user(
            email="format-invalide@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )

        self.client.force_authenticate(administrateur)

        reponse = self.client.get(
            reverse("export-attributions"),
            {"format": "doc"},
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_creer_et_lister_profil_export_personnel(self):
        modele = get_user_model()

        administrateur = modele.objects.create_user(
            email="profil.exports@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )

        self.client.force_authenticate(administrateur)

        type_carte = TypeCarte.objects.create(
            nom="Carte du personnel",
            code="CARTE_PERSONNEL_EXPORT",
        )

        champ = ChampCarte.objects.create(
            type_carte=type_carte,
            libelle="Service",
            code="service",
            type_champ=ChampCarte.TypeChamp.TEXTE,
            visible_export=True,
        )

        response = self.client.post(
            reverse("profil-export-list"),
            {
                "nom": "Impression personnel",
                "type_carte": type_carte.pk,
                "format_fichier": "XLSX",
                "champs": [
                    {
                        "code": "identifiant_interne",
                        "libelle": "ID",
                    },
                    {
                        "code": f"champ:{champ.code}",
                        "libelle": "Service",
                    },
                ],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        self.assertEqual(
            self.client.get(
                reverse("profil-export-list")
            ).data["count"],
            1,
        )

    def test_export_csv_utilise_profil_et_champ_dynamique(self):
        modele = get_user_model()

        administrateur = modele.objects.create_user(
            email="export.profil.dynamique@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )

        self.client.force_authenticate(administrateur)

        type_carte = TypeCarte.objects.create(
            nom="Carte professionnelle",
            code="CARTE_PROFESSIONNELLE_EXPORT",
        )

        champ = ChampCarte.objects.create(
            type_carte=type_carte,
            libelle="Service",
            code="service",
            type_champ=ChampCarte.TypeChamp.TEXTE,
            visible_export=True,
        )

        personne = Personne.objects.create(
            nom="Diallo",
            prenoms="Moussa",
        )

        demande = DemandeCarte.objects.create(
            personne=personne,
            type_carte=type_carte,
            origine=DemandeCarte.Origine.ADMINISTRATEUR,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            statut=DemandeCarte.Statut.VALIDEE,
            informations_specifiques={
                "service": "Informatique",
            },
        )

        Attribution.objects.create(
            personne=personne,
            type_carte=type_carte,
            demande_origine=demande,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
            statut=Attribution.Statut.PRETE_PRODUCTION,
        )

        profil = ProfilExport.objects.create(
            utilisateur=administrateur,
            nom="Services",
            type_carte=type_carte,
            format_fichier="CSV",
            champs=[
                {
                    "code": f"champ:{champ.code}",
                    "libelle": "Service personnalisé",
                },
                {
                    "code": "prenoms",
                    "libelle": "Prénom choisi",
                },
            ],
        )

        response = self.client.get(
            reverse("export-attributions"),
            {
                "type_carte": type_carte.pk,
                "profil": profil.pk,
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            getattr(response, "data", None),
        )

        rows = list(
            csv.reader(
                StringIO(
                    response.content.decode("utf-8-sig")
                )
            )
        )

        self.assertEqual(
            rows,
            [
                [
                    "Service personnalisé",
                    "Prénom choisi",
                ],
                [
                    "Informatique",
                    "Moussa",
                ],
            ],
        )

    def test_export_filtre_sur_une_branche_et_inclut_les_dossiers_valides(self):
        modele = get_user_model()
        administrateur = modele.objects.create_user(
            email="export-branche@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )
        self.client.force_authenticate(administrateur)
        type_carte = TypeCarte.objects.create(
            nom="Carte branche",
            code="CARTE_BRANCHE_EXPORT",
        )
        parent = Structure.objects.create(
            nom="Faculté des sciences",
            code="FAC_SCIENCES",
            type_structure=Structure.Type.FACULTE,
            type_carte=type_carte,
        )
        child = Structure.objects.create(
            nom="Département Nord",
            code="DEP_NORD_EXPORT",
            type_structure=Structure.Type.DEPARTEMENT,
            structure_parente=parent,
            type_carte=type_carte,
        )
        personne = Personne.objects.create(nom="Mahamat", prenoms="Amina")
        Appartenance.objects.create(
            personne=personne,
            structure=child,
            date_debut="2026-01-01",
        )
        demande = DemandeCarte.objects.create(
            personne=personne,
            type_carte=type_carte,
            origine=DemandeCarte.Origine.ADMINISTRATEUR,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            statut=DemandeCarte.Statut.VALIDEE,
        )
        Attribution.objects.create(
            personne=personne,
            type_carte=type_carte,
            demande_origine=demande,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
            statut=Attribution.Statut.EN_PREPARATION,
        )

        response = self.client.get(
            reverse("export-attributions"),
            {"format": "csv", "structure": parent.pk},
        )
        rows = list(csv.reader(StringIO(response.content.decode("utf-8-sig"))))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(rows), 2)
        self.assertIn("Amina", rows[1])

    def test_apercu_exclut_par_defaut_les_attributions_non_validees(self):
        modele = get_user_model()

        administrateur = modele.objects.create_user(
            email="apercu.exports@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.ADMIN,
        )

        self.client.force_authenticate(administrateur)

        type_carte = TypeCarte.objects.create(
            nom="Carte temporaire",
            code="CARTE_TEMP_EXPORT",
        )

        campagne = Campagne.objects.create(
            nom="Campagne export",
            type_carte=type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )

        personne = Personne.objects.create(
            nom="Ali",
            prenoms="Moussa",
        )

        demande = DemandeCarte.objects.create(
            personne=personne,
            type_carte=type_carte,
            campagne=campagne,
            origine=DemandeCarte.Origine.CAMPAGNE,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
        )

        Attribution.objects.create(
            personne=personne,
            type_carte=type_carte,
            demande_origine=demande,
            campagne=campagne,
            date_debut_validite="2026-01-01",
            date_fin_validite="2026-12-31",
            statut=Attribution.Statut.EN_PREPARATION,
        )

        response = self.client.get(
            reverse("apercu-export")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        self.assertEqual(
            response.data["nombre_dossiers"],
            0,
        )

        self.assertFalse(
            response.data["inclut_non_valides"]
        )
