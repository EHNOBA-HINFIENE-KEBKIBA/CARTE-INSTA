from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte
from .models import ConfigurationStructureType, ModeleStructure, Structure


class StructuresApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.utilisateur = utilisateur_modele.objects.create_user(
            email="agent.structures@example.com",
            password="MotDePasseTresSolide!2026",
            role="ADMIN",
        )
        self.client.force_authenticate(self.utilisateur)
        self.personne = Personne.objects.create(
            nom="Mahamat",
            prenoms="Ali",
        )

    def test_creer_structure_hierarchique(self):
        etablissement = self.client.post(
            reverse("structure-list"),
            {
                "nom": "INSTA",
                "code": "INSTA",
                "type_structure": "ETABLISSEMENT",
            },
            format="json",
        )
        structure_parente = etablissement.data["id"]

        departement = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Département informatique",
                "code": "DEP_INFO",
                "type_structure": "DEPARTEMENT",
                "structure_parente": structure_parente,
            },
            format="json",
        )
        reponse = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Génie logiciel",
                "code": "GENIE_LOG",
                "type_structure": "FILIERE",
                "structure_parente": departement.data["id"],
            },
            format="json",
        )

        self.assertEqual(etablissement.status_code, status.HTTP_201_CREATED)
        self.assertEqual(departement.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.data["structure_parente"], departement.data["id"])

    def test_refuser_niveau_sans_filiere_parente(self):
        reponse = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Licence 1",
                "code": "L1",
                "type_structure": "NIVEAU",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_creer_niveau_sous_une_deuxieme_filiere_du_departement(self):
        departement = Structure.objects.create(
            nom="Département informatique",
            code="DEP_INFO",
            type_structure=Structure.Type.DEPARTEMENT,
        )
        premiere_filiere = Structure.objects.create(
            nom="Génie logiciel",
            code="GENIE_LOG",
            type_structure=Structure.Type.FILIERE,
            structure_parente=departement,
        )
        seconde_filiere = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Génie biologique",
                "code": "GENIE_BIO",
                "type_structure": Structure.Type.FILIERE,
                "structure_parente": departement.pk,
            },
            format="json",
        )
        self.assertEqual(seconde_filiere.status_code, status.HTTP_201_CREATED)

        premier_niveau = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Licence 1",
                "code": "LICENCE_1",
                "type_structure": Structure.Type.NIVEAU,
                "structure_parente": premiere_filiere.pk,
            },
            format="json",
        )
        niveau = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Licence 1",
                "code": "LICENCE_1",
                "type_structure": Structure.Type.NIVEAU,
                "structure_parente": seconde_filiere.data["id"],
            },
            format="json",
        )
        niveau_doublon = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Licence 1",
                "code": "LICENCE_1",
                "type_structure": Structure.Type.NIVEAU,
                "structure_parente": seconde_filiere.data["id"],
            },
            format="json",
        )

        self.assertEqual(premier_niveau.status_code, status.HTTP_201_CREATED)
        self.assertEqual(niveau.status_code, status.HTTP_201_CREATED, niveau.data)
        self.assertEqual(
            niveau_doublon.status_code,
            status.HTTP_201_CREATED,
            niveau_doublon.data,
        )
        self.assertEqual(
            niveau.data["structure_parente"],
            seconde_filiere.data["id"],
        )

    def test_recherche_structure(self):
        Structure.objects.create(
            nom="Département informatique",
            code="DEP_INFO",
            type_structure="DEPARTEMENT",
        )

        reponse = self.client.get(
            reverse("structure-list"),
            {"recherche": "informatique"},
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)

    def test_creer_appartenance(self):
        structure = Structure.objects.create(
            nom="Service informatique",
            code="SERV_INFO",
            type_structure="SERVICE",
        )

        reponse = self.client.post(
            reverse("appartenance-list"),
            {
                "personne": self.personne.pk,
                "structure": structure.pk,
                "fonction": "Technicien",
                "date_debut": "2026-01-01",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.data["fonction"], "Technicien")

    def test_mandat_refuse_date_invalide(self):
        organisation = Structure.objects.create(
            nom="Chambre des délégués",
            code="CHAMBRE",
            type_structure="ORGANISATION",
        )

        reponse = self.client.post(
            reverse("mandat-list"),
            {
                "personne": self.personne.pk,
                "organisation": organisation.pk,
                "fonction": "Président",
                "date_debut": "2026-12-01",
                "date_fin_prevue": "2026-01-01",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_agent_peut_lire_mais_pas_modifier_les_structures(self):
        agent = get_user_model().objects.create_user(
            email="agent.lecture@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(agent)

        lecture = self.client.get(reverse("structure-list"))
        creation = self.client.post(
            reverse("structure-list"),
            {
                "nom": "Nouveau département",
                "code": "NOUV_DEP",
                "type_structure": "DEPARTEMENT",
            },
            format="json",
        )

        self.assertEqual(lecture.status_code, status.HTTP_200_OK)
        self.assertEqual(creation.status_code, status.HTTP_403_FORBIDDEN)

    def test_modeles_preconfigures_et_configuration_personnalisee(self):
        modeles = self.client.get(reverse("modele-structure-list"))
        self.assertEqual(modeles.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(modeles.data["count"], 5)

        type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE_STRUCTURE",
        )
        modele = ModeleStructure.objects.get(code="MODELE_ETUDIANTE")
        reponse = self.client.post(
            reverse("configuration-structure-list"),
            {
                "type_carte": type_carte.pk,
                "modele_origine": modele.pk,
                "niveaux_personnalises": [
                    {"code": "departement", "label": "Département", "type_structure": "DEPARTEMENT"},
                    {"code": "specialite", "label": "Spécialité", "type_structure": "FILIERE"},
                ],
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        configuration = ConfigurationStructureType.objects.get(type_carte=type_carte)
        self.assertEqual(configuration.niveaux_personnalises[1]["label"], "Spécialité")
