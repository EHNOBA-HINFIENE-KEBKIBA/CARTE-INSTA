from datetime import timedelta

from django.contrib.auth import get_user_model
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.structures.models import Appartenance, Structure
from apps.types_cartes.models import ChampCarte, TypeCarte
from apps.demandes.models import DemandeCarte, SoumissionPublique
from apps.personnes.models import IdentifiantPersonne, Personne
from .models import Campagne, ElementCampagneAutorise


class CampagnesApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.utilisateur = utilisateur_modele.objects.create_user(
            email="agent.campagnes@example.com",
            password="MotDePasseTresSolide!2026",
            role="ADMIN",
        )
        self.client.force_authenticate(self.utilisateur)
        self.type_carte = TypeCarte.objects.create(
            nom="Carte étudiante",
            code="CARTE_ETUDIANTE",
        )

    def test_creer_campagne(self):
        reponse = self.client.post(
            reverse("campagne-list"),
            {
                "nom": "Campagne 2026",
                "type_carte": self.type_carte.pk,
                "date_debut": "2026-01-10",
                "date_fin": "2026-03-10",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            reponse.data["reference"].startswith("CAMP-")
        )

    def test_verrouiller_type_carte_campagne_active(self):
        campagne = Campagne.objects.create(
            nom="Campagne active",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        autre_type = TypeCarte.objects.create(
            nom="Carte temporaire",
            code="CARTE_TEMPORAIRE_TEST",
        )

        reponse = self.client.patch(
            reverse("campagne-detail", args=[campagne.pk]),
            {"type_carte": autre_type.pk},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_activation_enregistre_snapshot_et_version(self):
        ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Matricule",
            code="matricule",
            type_champ=ChampCarte.TypeChamp.MATRICULE,
            obligatoire=True,
        )
        campagne = Campagne.objects.create(
            nom="Campagne à activer",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )

        reponse = self.client.patch(
            reverse("campagne-detail", args=[campagne.pk]),
            {"statut": "ACTIVE"},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        campagne.refresh_from_db()
        self.assertTrue(campagne.formulaire_snapshot)
        self.assertEqual(
            campagne.formulaire_snapshot["champs"][0]["code"],
            "matricule",
        )

    def test_reactivation_publie_la_nouvelle_configuration_du_formulaire(self):
        campagne = Campagne.objects.create(
            nom="Campagne à republier",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        campagne.statut = Campagne.Statut.CLOTUREE
        campagne.save(update_fields=["statut"])

        ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Département",
            code="departement",
            type_champ=ChampCarte.TypeChamp.STRUCTURE,
            type_structure=ChampCarte.TypeStructure.DEPARTEMENT,
            obligatoire=True,
        )
        self.type_carte.configuration_version += 1
        self.type_carte.save(update_fields=["configuration_version"])

        response = self.client.patch(
            reverse("campagne-detail", args=[campagne.pk]),
            {"statut": "ACTIVE"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        campagne.refresh_from_db()
        self.assertEqual(campagne.formulaire_version, 2)
        self.assertEqual(
            campagne.formulaire_snapshot["champs"][0]["type_structure"],
            "DEPARTEMENT",
        )

    def test_refuser_dates_incorrectes(self):
        reponse = self.client.post(
            reverse("campagne-list"),
            {
                "nom": "Campagne invalide",
                "type_carte": self.type_carte.pk,
                "date_debut": "2026-05-10",
                "date_fin": "2026-05-01",
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_filtrer_campagnes_actives(self):
        Campagne.objects.create(
            nom="Campagne active",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )

        reponse = self.client.get(
            reverse("campagne-list"),
            {"statut": "ACTIVE"},
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)

    def test_affecter_agent_a_campagne(self):
        campagne = Campagne.objects.create(
            nom="Campagne collecte",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )

        reponse = self.client.post(
            reverse("affectation-campagne-list"),
            {
                "campagne": campagne.pk,
                "agent": self.utilisateur.pk,
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)

    def test_selectionner_elements_de_structure_pour_une_campagne(self):
        campagne = Campagne.objects.create(
            nom="Campagne ciblée",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        departement = Structure.objects.create(
            nom="Génie informatique",
            code="GI",
            type_structure=Structure.Type.DEPARTEMENT,
            type_carte=self.type_carte,
        )

        reponse = self.client.post(
            reverse("element-campagne-autorise-list"),
            {
                "campagne": campagne.pk,
                "structure": departement.pk,
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        campagne.refresh_from_db()
        self.assertEqual(
            list(campagne.elements_structure_autorises.values_list("structure_id", flat=True)),
            [departement.pk],
        )

    def test_formulaire_public_expose_les_descendants_du_departement_autorise(self):
        departement = Structure.objects.create(
            nom="Génie mécanique",
            code="DEP-GM",
            type_structure=Structure.Type.DEPARTEMENT,
            type_carte=self.type_carte,
        )
        filiere = Structure.objects.create(
            nom="Génie mécanique",
            code="FILIERE-GM",
            type_structure=Structure.Type.FILIERE,
            structure_parente=departement,
            type_carte=self.type_carte,
        )
        niveau = Structure.objects.create(
            nom="Licence 1",
            code="LICENCE_1",
            type_structure=Structure.Type.NIVEAU,
            structure_parente=filiere,
            type_carte=self.type_carte,
        )
        autre_departement = Structure.objects.create(
            nom="Génie logiciel",
            code="DEP-GL",
            type_structure=Structure.Type.DEPARTEMENT,
            type_carte=self.type_carte,
        )
        campagne = Campagne.objects.create(
            nom="Collecte mécanique",
            type_carte=self.type_carte,
            date_debut=timezone.localdate(),
            date_fin=timezone.localdate(),
            statut=Campagne.Statut.ACTIVE,
            collecte_publique_active=True,
        )
        ElementCampagneAutorise.objects.create(
            campagne=campagne,
            structure=departement,
        )
        self.client.force_authenticate(user=None)

        response = self.client.get(
            reverse("formulaire-public-campagne", args=[campagne.jeton_public]),
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {item["id"] for item in response.data["structures"]},
            {departement.pk, filiere.pk, niveau.pk},
        )
        self.assertNotIn(
            autre_departement.pk,
            {item["id"] for item in response.data["structures"]},
        )

    def test_agent_ne_peut_pas_creer_une_campagne(self):
        agent = get_user_model().objects.create_user(
            email="agent.collecte@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(agent)

        reponse = self.client.post(
            reverse("campagne-list"),
            {
                "nom": "Campagne refusée",
                "type_carte": self.type_carte.pk,
                "date_debut": "2026-01-10",
                "date_fin": "2026-03-10",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)

    def test_formulaire_public_soumet_et_protege_les_doublons(self):
        campagne = Campagne.objects.create(
            nom="Collecte publique",
            type_carte=self.type_carte,
            date_debut=timezone.localdate(),
            date_fin=timezone.localdate(),
            statut=Campagne.Statut.ACTIVE,
            collecte_publique_active=True,
        )
        self.client.force_authenticate(user=None)
        url = reverse("formulaire-public-campagne", args=[campagne.jeton_public])

        schema = self.client.get(url)
        self.assertEqual(schema.status_code, status.HTTP_200_OK)
        self.assertEqual(schema.data["nom"], campagne.nom)

        data = {
            "cle_idempotence": "b7da8045-9442-4c62-9a7a-028d3c21fc5d",
            "nom": "Mahamat",
            "prenoms": "Amina",
            "email": "amina@example.com",
            "date_naissance": "2005-04-03",
            "matricule": "GI26-L1-001",
            "informations_specifiques": "{}",
        }
        response = self.client.post(url, data, format="multipart")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Personne.objects.count(), 1)
        self.assertEqual(DemandeCarte.objects.count(), 1)
        self.assertEqual(SoumissionPublique.objects.count(), 1)
        demande = DemandeCarte.objects.get()
        self.assertIsNone(demande.agent_responsable)
        self.assertEqual(
            demande.source_collecte,
            DemandeCarte.SourceCollecte.WEB_PUBLIC,
        )

        replay = self.client.post(url, data, format="multipart")
        self.assertEqual(replay.status_code, status.HTTP_200_OK)
        self.assertTrue(replay.data["rejouee"])
        self.assertEqual(DemandeCarte.objects.count(), 1)

        duplicate = {
            **data,
            "cle_idempotence": "9472a94f-39bc-4b2f-8741-c8cfd5df9df0",
        }
        duplicate_response = self.client.post(url, duplicate, format="multipart")
        self.assertEqual(duplicate_response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(Personne.objects.count(), 1)

    def test_formulaire_public_refuse_un_type_de_structure_incorrect(self):
        ChampCarte.objects.create(
            type_carte=self.type_carte,
            libelle="Département",
            code="departement",
            type_champ=ChampCarte.TypeChamp.STRUCTURE,
            type_structure=ChampCarte.TypeStructure.DEPARTEMENT,
            obligatoire=True,
        )
        filiere = Structure.objects.create(
            nom="Génie logiciel",
            code="FILIERE_GL",
            type_structure=Structure.Type.FILIERE,
            type_carte=self.type_carte,
        )
        campagne = Campagne.objects.create(
            nom="Collecte publique avec structures",
            type_carte=self.type_carte,
            date_debut=timezone.localdate(),
            date_fin=timezone.localdate(),
            statut=Campagne.Statut.ACTIVE,
            collecte_publique_active=True,
        )
        self.client.force_authenticate(user=None)

        response = self.client.post(
            reverse("formulaire-public-campagne", args=[campagne.jeton_public]),
            {
                "cle_idempotence": "e07f9743-3f8f-497c-8628-bdb78e905cbc",
                "nom": "Mahamat",
                "prenoms": "Amina",
                "email": "amina@example.com",
                "date_naissance": "2005-04-03",
                "matricule": "GE26-L1-002",
                "informations_specifiques": f'{{"departement": {filiere.pk}}}',
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("departement", response.data["informations_specifiques"])

    def test_formulaire_public_actualise_la_fiche_personne_reutilisee(self):
        person = Personne.objects.create(
            nom="Diallo",
            prenoms="Amina",
            telephone="",
            email="",
        )
        IdentifiantPersonne.objects.create(
            personne=person,
            type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
            valeur="ETU-100",
        )
        campaign = Campagne.objects.create(
            nom="Collecte personne existante",
            type_carte=self.type_carte,
            date_debut=timezone.localdate(),
            date_fin=timezone.localdate(),
            statut=Campagne.Statut.ACTIVE,
            collecte_publique_active=True,
        )
        self.client.force_authenticate(user=None)

        response = self.client.post(
            reverse("formulaire-public-campagne", args=[campaign.jeton_public]),
            {
                "cle_idempotence": "d2db193c-1e08-48b5-842a-56e50507af77",
                "nom": "Diallo",
                "prenoms": "Amina",
                "telephone": "+23566123456",
                "email": "amina@example.com",
                "date_naissance": "2005-04-03",
                "matricule": "ETU-100",
                "informations_specifiques": "{}",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        person.refresh_from_db()
        self.assertEqual(person.telephone, "+23566123456")
        self.assertEqual(person.email, "amina@example.com")
        self.assertEqual(person.date_naissance.isoformat(), "2005-04-03")

    def test_formulaire_public_refuse_campagne_fermee(self):
        campagne = Campagne.objects.create(
            nom="Campagne fermée",
            type_carte=self.type_carte,
            date_debut=timezone.localdate(),
            date_fin=timezone.localdate(),
            statut=Campagne.Statut.CLOTUREE,
            collecte_publique_active=True,
        )
        self.client.force_authenticate(user=None)

        response = self.client.get(
            reverse("formulaire-public-campagne", args=[campagne.jeton_public])
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_formulaire_public_cree_et_historise_appartenances_academiques(self):
        departement = Structure.objects.create(
            nom="Génie informatique",
            code="GI",
            type_structure=Structure.Type.DEPARTEMENT,
        )
        filiere = Structure.objects.create(
            nom="Génie logiciel",
            code="GI-GL",
            type_structure=Structure.Type.FILIERE,
            structure_parente=departement,
        )
        niveau_1 = Structure.objects.create(
            nom="Licence 1",
            code="GI-GL-L1",
            type_structure=Structure.Type.NIVEAU,
            structure_parente=filiere,
        )
        niveau_2 = Structure.objects.create(
            nom="Licence 2",
            code="GI-GL-L2",
            type_structure=Structure.Type.NIVEAU,
            structure_parente=filiere,
        )
        for code, label in (
            ("departement", "Département"),
            ("filiere", "Filière"),
            ("niveau", "Niveau"),
        ):
            ChampCarte.objects.create(
                type_carte=self.type_carte,
                libelle=label,
                code=code,
                type_champ=ChampCarte.TypeChamp.STRUCTURE,
                obligatoire=True,
            )

        today = timezone.localdate()
        yesterday = today - timedelta(days=1)
        first_campaign = Campagne.objects.create(
            nom="Collecte GI",
            type_carte=self.type_carte,
            date_debut=yesterday,
            date_fin=today,
            statut=Campagne.Statut.ACTIVE,
            collecte_publique_active=True,
        )
        ElementCampagneAutorise.objects.create(
            campagne=first_campaign,
            structure=departement,
        )
        second_campaign = Campagne.objects.create(
            nom="Collecte GI suivante",
            type_carte=self.type_carte,
            date_debut=today,
            date_fin=today,
            statut=Campagne.Statut.ACTIVE,
            collecte_publique_active=True,
        )
        self.client.force_authenticate(user=None)

        def submit(campaign, key, level):
            return self.client.post(
                reverse("formulaire-public-campagne", args=[campaign.jeton_public]),
                {
                    "cle_idempotence": key,
                    "nom": "Mahamat",
                    "prenoms": "Amina",
                    "email": "amina@example.com",
                    "date_naissance": "2005-04-03",
                    "matricule": "GI26-L1-001",
                    "informations_specifiques": (
                        f'{{"departement": {departement.pk}, '
                        f'"filiere": {filiere.pk}, "niveau": {level.pk}}}'
                    ),
                },
                format="multipart",
            )

        first_response = submit(
            first_campaign,
            "b7da8045-9442-4c62-9a7a-028d3c21fc5d",
            niveau_1,
        )
        self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)
        person = Personne.objects.get(email="amina@example.com")
        first_memberships = Appartenance.objects.filter(
            personne=person,
            active=True,
        )
        self.assertEqual(first_memberships.count(), 3)

        second_response = submit(
            second_campaign,
            "9472a94f-39bc-4b2f-8741-c8cfd5df9df0",
            niveau_2,
        )

        self.assertEqual(second_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Personne.objects.filter(email="amina@example.com").count(), 1)
        self.assertEqual(
            Appartenance.objects.filter(
                personne=person,
                structure=niveau_1,
                active=False,
                date_fin=yesterday,
            ).count(),
            1,
        )
        self.assertEqual(
            Appartenance.objects.filter(
                personne=person,
                structure=niveau_2,
                active=True,
                date_debut=today,
            ).count(),
            1,
        )
        self.assertEqual(
            Appartenance.objects.filter(personne=person, active=True).count(),
            3,
        )

    def test_formulaire_public_refuse_une_hierarchie_academique_incoherente(self):
        departement_a = Structure.objects.create(
            nom="Génie informatique",
            code="DEP-GI",
            type_structure=Structure.Type.DEPARTEMENT,
        )
        departement_b = Structure.objects.create(
            nom="Génie électrique",
            code="DEP-GE",
            type_structure=Structure.Type.DEPARTEMENT,
        )
        filiere = Structure.objects.create(
            nom="Automatique",
            code="GE-AUTO",
            type_structure=Structure.Type.FILIERE,
            structure_parente=departement_b,
        )
        niveau = Structure.objects.create(
            nom="Licence 1",
            code="GE-AUTO-L1",
            type_structure=Structure.Type.NIVEAU,
            structure_parente=filiere,
        )
        for code, label in (
            ("departement", "Département"),
            ("filiere", "Filière"),
            ("niveau", "Niveau"),
        ):
            ChampCarte.objects.create(
                type_carte=self.type_carte,
                libelle=label,
                code=code,
                type_champ=ChampCarte.TypeChamp.STRUCTURE,
                obligatoire=True,
            )
        campagne = Campagne.objects.create(
            nom="Collecte incohérente",
            type_carte=self.type_carte,
            date_debut=timezone.localdate(),
            date_fin=timezone.localdate(),
            statut=Campagne.Statut.ACTIVE,
            collecte_publique_active=True,
        )
        self.client.force_authenticate(user=None)

        response = self.client.post(
            reverse("formulaire-public-campagne", args=[campagne.jeton_public]),
            {
                "cle_idempotence": "b7da8045-9442-4c62-9a7a-028d3c21fc5d",
                "nom": "Mahamat",
                "prenoms": "Amina",
                "email": "amina@example.com",
                "date_naissance": "2005-04-03",
                "matricule": "GE26-L1-001",
                "informations_specifiques": (
                    f'{{"departement": {departement_a.pk}, '
                    f'"filiere": {filiere.pk}, "niveau": {niveau.pk}}}'
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Personne.objects.count(), 0)
        self.assertEqual(DemandeCarte.objects.count(), 0)