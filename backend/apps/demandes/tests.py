
from datetime import date
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.personnes.models import IdentifiantPersonne, Personne
from apps.campagnes.models import AffectationCampagne, Campagne, ElementCampagneAutorise
from apps.structures.models import Appartenance, Structure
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

    def test_valider_les_champs_depuis_le_snapshot_de_la_campagne(self):
        ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Champ courant",
            code="champ_courant",
            type_champ=ChampCarte.TypeChamp.TEXTE,
        )
        snapshot = {
            "version": 1,
            "type_carte": {
                "id": self.type_carte.pk,
                "photographie_obligatoire": False,
            },
            "champs": [
                {
                    "id": 1,
                    "code": "champ_historique",
                    "libelle": "Champ historique",
                    "type_champ": "TEXTE",
                    "type_structure": "",
                    "obligatoire": True,
                    "options": [],
                    "longueur_minimale": None,
                    "longueur_maximale": None,
                },
            ],
        }
        campagne = Campagne.objects.create(
            nom="Snapshot demande",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
            formulaire_version=1,
            formulaire_snapshot=snapshot,
        )

        accepted = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "campagne": campagne.pk,
                "origine": "CAMPAGNE",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {"champ_historique": "valeur"},
            },
            format="json",
        )
        rejected = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": Personne.objects.create(
                    nom="Nouvelle",
                    prenoms="Configuration",
                ).pk,
                "type_carte": self.type_carte.pk,
                "campagne": campagne.pk,
                "origine": "CAMPAGNE",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {"champ_courant": "valeur"},
            },
            format="json",
        )

        self.assertEqual(accepted.status_code, status.HTTP_201_CREATED, accepted.data)
        self.assertEqual(rejected.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("champ_courant", rejected.data["informations_specifiques"])

    def test_refuser_demande_sans_photo_principale_obligatoire(self):
        self.type_carte.photographie_obligatoire = True
        self.type_carte.save(update_fields=("photographie_obligatoire",))
        response = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "origine": "AGENT",
                "motif": "PREMIERE_DELIVRANCE",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("personne", response.data)

    def test_champ_photo_obligatoire_exige_aussi_la_photo_principale(self):
        ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Portrait",
            code="portrait",
            type_champ=ChampCarte.TypeChamp.PHOTO,
            obligatoire=True,
        )
        response = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "origine": "AGENT",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {"portrait": "portrait.jpg"},
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("personne", response.data)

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

    def test_rechercher_demande_par_matricule_reference_et_identifiant_interne(self):
        IdentifiantPersonne.objects.create(
            personne=self.personne,
            type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
            valeur="ETU-2026-042",
        )
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.admin,
        )

        for recherche in (
            "ETU-2026-042",
            demande.reference,
            self.personne.identifiant_interne,
        ):
            response = self.client.get(
                reverse("demande-carte-list"),
                {"recherche": recherche},
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data["count"], 1)

    def test_pagination_page_size_and_ordering(self):
        for index in range(12):
            DemandeCarte.objects.create(
                personne=Personne.objects.create(
                    nom=f"Nom{index:02d}",
                    prenoms=f"Prenom{index:02d}",
                ),
                type_carte=self.type_carte,
                origine=DemandeCarte.Origine.AGENT,
                motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
                agent_responsable=self.admin,
            )

        response = self.client.get(
            reverse("demande-carte-list"),
            {"page": 2, "page_size": 10, "ordering": "personne__nom"},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 12)
        self.assertEqual(len(response.data["results"]), 2)

    def test_combiner_statut_campagne_source_et_dates(self):
        campagne = Campagne.objects.create(
            nom="Campagne filtrée",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            campagne=campagne,
            origine=DemandeCarte.Origine.CAMPAGNE,
            source_collecte=DemandeCarte.SourceCollecte.WEB_PUBLIC,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.admin,
            statut=DemandeCarte.Statut.VALIDEE,
            date_demande="2026-06-15",
        )
        response = self.client.get(
            reverse("demande-carte-list"),
            {
                "campagne": campagne.pk,
                "type_carte": self.type_carte.pk,
                "statut": "VALIDEE",
                "source": "WEB_PUBLIC",
                "agent": self.admin.pk,
                "date_debut": "2026-06-01",
                "date_fin": "2026-06-30",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)

    def test_filtres_structure_departement_filiere_niveau(self):
        department = Structure.objects.create(
            nom="Informatique",
            code="DEP_INFO",
            type_structure=Structure.Type.DEPARTEMENT,
            type_carte=self.type_carte,
        )
        track = Structure.objects.create(
            nom="Génie logiciel",
            code="GENIE_LOGICIEL",
            type_structure=Structure.Type.FILIERE,
            structure_parente=department,
            type_carte=self.type_carte,
        )
        level = Structure.objects.create(
            nom="Licence 1",
            code="LICENCE_1",
            type_structure=Structure.Type.NIVEAU,
            structure_parente=track,
            type_carte=self.type_carte,
        )
        Appartenance.objects.create(
            personne=self.personne,
            structure=department,
            date_debut=date(2026, 1, 1),
        )
        Appartenance.objects.create(
            personne=self.personne,
            structure=track,
            date_debut=date(2026, 1, 1),
        )
        Appartenance.objects.create(
            personne=self.personne,
            structure=level,
            date_debut=date(2026, 1, 1),
        )
        DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.admin,
        )

        for param, structure in (
            ("departement", department),
            ("filiere", track),
            ("niveau", level),
        ):
            response = self.client.get(
                reverse("demande-carte-list"),
                {param: structure.pk},
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data["count"], 1)

    def test_indicateurs_respectent_les_filtres_actifs(self):
        campagne = Campagne.objects.create(
            nom="Campagne indicateurs",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            campagne=campagne,
            origine=DemandeCarte.Origine.CAMPAGNE,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.admin,
            statut=DemandeCarte.Statut.VALIDEE,
        )

        response = self.client.get(
            reverse("demande-carte-indicateurs"),
            {"campagne": campagne.pk},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total"], 1)
        self.assertEqual(response.data["valides"], 1)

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

    def test_agent_affecte_peut_soumettre_et_renvoyer_une_correction(self):
        modele = get_user_model()
        agent = modele.objects.create_user(
            email="agent.collecte@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.AGENT,
        )
        campagne = Campagne.objects.create(
            nom="Collecte agent",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        AffectationCampagne.objects.create(campagne=campagne, agent=agent)
        self.client.force_authenticate(agent)

        personne_response = self.client.post(
            f"{reverse('personne-list')}?campagne={campagne.pk}",
            {"nom": "Agent", "prenoms": "Autorisé"},
            format="json",
        )
        self.assertEqual(
            personne_response.status_code,
            status.HTTP_201_CREATED,
            personne_response.data,
        )

        response = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": personne_response.data["id"],
                "type_carte": self.type_carte.pk,
                "campagne": campagne.pk,
                "origine": "AGENT",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {},
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["statut"], DemandeCarte.Statut.SOUMISE)
        self.assertEqual(response.data["agent_responsable"], agent.pk)
        self.assertEqual(
            self.client.get(
                reverse("demande-carte-detail", args=[response.data["id"]])
            ).status_code,
            status.HTTP_200_OK,
        )

        demande = DemandeCarte.objects.get(pk=response.data["id"])
        demande.statut = DemandeCarte.Statut.A_CORRIGER
        demande.save(update_fields=("statut",))
        autre_personne = Personne.objects.create(nom="Autre", prenoms="Personne")
        unauthorized_response = self.client.patch(
            reverse("demande-carte-detail", args=[demande.pk]),
            {"personne": autre_personne.pk},
            format="json",
        )
        self.assertEqual(
            unauthorized_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        correction_response = self.client.patch(
            reverse("demande-carte-detail", args=[demande.pk]),
            {"statut": DemandeCarte.Statut.EN_ATTENTE_CONTROLE},
            format="json",
        )

        self.assertEqual(correction_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            correction_response.data["statut"],
            DemandeCarte.Statut.EN_ATTENTE_CONTROLE,
        )

    def test_agent_ne_peut_pas_soumettre_une_personne_hors_campagne(self):
        modele = get_user_model()
        agent = modele.objects.create_user(
            email="agent.perimetre@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.AGENT,
        )
        campagne = Campagne.objects.create(
            nom="Campagne protégée",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        AffectationCampagne.objects.create(campagne=campagne, agent=agent)
        self.client.force_authenticate(agent)

        reponse = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "campagne": campagne.pk,
                "origine": "AGENT",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {},
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("personne", reponse.data)

    def test_confirmation_personne_est_nullable_et_retournee(self):
        reponse = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "origine": "ADMINISTRATEUR",
                "motif": "PREMIERE_DELIVRANCE",
                "confirmation_personne": False,
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED, reponse.data)
        self.assertIs(reponse.data["confirmation_personne"], False)
        detail = self.client.get(
            reverse("demande-carte-detail", args=[reponse.data["id"]])
        )
        self.assertEqual(detail.data["confirmation_personne"], False)

        absent = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": Personne.objects.create(
                    nom="Sans",
                    prenoms="Réponse",
                ).pk,
                "type_carte": self.type_carte.pk,
                "origine": "ADMINISTRATEUR",
                "motif": "PREMIERE_DELIVRANCE",
                "confirmation_personne": None,
            },
            format="json",
        )
        self.assertEqual(absent.status_code, status.HTTP_201_CREATED, absent.data)
        self.assertIsNone(absent.data["confirmation_personne"])

    def test_structure_descendante_autorisee_par_le_departement_de_campagne(self):
        ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Filière",
            code="filiere",
            type_champ=ChampCarte.TypeChamp.STRUCTURE,
            type_structure=ChampCarte.TypeStructure.FILIERE,
            obligatoire=True,
        )
        departement = Structure.objects.create(
            nom="Génie mécanique",
            code="DEPT_GM",
            type_structure=Structure.Type.DEPARTEMENT,
            type_carte=self.type_carte,
        )
        filiere = Structure.objects.create(
            nom="Génie mécanique",
            code="FILIERE_GM",
            type_structure=Structure.Type.FILIERE,
            structure_parente=departement,
            type_carte=self.type_carte,
        )
        campagne = Campagne.objects.create(
            nom="Collecte mécanique",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        ElementCampagneAutorise.objects.create(
            campagne=campagne,
            structure=departement,
        )

        response = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": self.personne.pk,
                "type_carte": self.type_carte.pk,
                "campagne": campagne.pk,
                "origine": "ADMINISTRATEUR",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {"filiere": filiere.pk},
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(
            response.data["informations_specifiques"]["filiere"],
            filiere.pk,
        )

        wrong_type_response = self.client.post(
            reverse("demande-carte-list"),
            {
                "personne": Personne.objects.create(nom="Autre", prenoms="Étudiant").pk,
                "type_carte": self.type_carte.pk,
                "campagne": campagne.pk,
                "origine": "ADMINISTRATEUR",
                "motif": "PREMIERE_DELIVRANCE",
                "informations_specifiques": {"filiere": departement.pk},
            },
            format="json",
        )

        self.assertEqual(
            wrong_type_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertIn("filiere", wrong_type_response.data["informations_specifiques"])

    def test_historique_de_demande_est_consultable(self):
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.ADMINISTRATEUR,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.admin,
        )

        response = self.client.get(
            reverse("demande-carte-historique", args=[demande.pk]),
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data[0]["action"], "Dossier créé")

    def test_document_dynamique_est_lie_au_champ_de_carte(self):
        champ = ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Photographie",
            code="portrait",
            type_champ=ChampCarte.TypeChamp.PHOTO,
            obligatoire=True,
        )
        demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.ADMINISTRATEUR,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            informations_specifiques={champ.code: "portrait.png"},
            agent_responsable=self.admin,
        )
        fichier = SimpleUploadedFile(
            "portrait.png",
            b"fake png bytes",
            content_type="image/png",
        )

        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                response = self.client.post(
                    reverse("document-demande-list"),
                    {
                        "demande": demande.pk,
                        "champ_code": champ.code,
                        "libelle": fichier.name,
                        "fichier": fichier,
                    },
                    format="multipart",
                )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["champ_code"], champ.code)
 