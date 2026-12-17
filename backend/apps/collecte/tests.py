import uuid

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.campagnes.models import AffectationCampagne, Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte
from .models import OperationSynchronisation


class SynchronisationApiTests(APITestCase):
    def setUp(self):
        self.agent = get_user_model().objects.create_user(
            email="collecte@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.agent)
        type_carte = TypeCarte.objects.create(nom="Étudiant", code="ETUDIANT")
        self.campagne = Campagne.objects.create(
            nom="Collecte",
            type_carte=type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        AffectationCampagne.objects.create(campagne=self.campagne, agent=self.agent)

    def test_recevoir_operation_hors_ligne(self):
        identifiant = uuid.uuid4()
        reponse = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(identifiant),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Ali", "prenoms": "Mina"},
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.data["statut"], "RECUE")

    def test_rejouer_meme_operation_ne_cree_pas_de_doublon(self):
        identifiant = uuid.uuid4()
        donnees = {
            "identifiant_operation": str(identifiant),
            "campagne": self.campagne.pk,
            "type_operation": "PERSONNE",
            "donnees": {"nom": "Ali"},
        }
        premiere = self.client.post(
            reverse("synchronisation-list"), donnees, format="json"
        )
        deuxieme = self.client.post(
            reverse("synchronisation-list"), donnees, format="json"
        )
        self.assertEqual(premiere.data["id"], deuxieme.data["id"])
        self.assertEqual(OperationSynchronisation.objects.count(), 1)

    def test_refuser_operation_dans_campagne_non_affectee(self):
        autre_agent = get_user_model().objects.create_user(
            email="autre@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(autre_agent)
        reponse = self.client.post(
            reverse("synchronisation-list"),
            {
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Ali"},
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_traiter_operation_personne_et_rejouer_sans_doublon(self):
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Ali", "prenoms": "Mina"},
            },
            format="json",
        )
        url_traitement = reverse(
            "synchronisation-traiter",
            args=[reception.data["id"]],
        )
        premier_traitement = self.client.post(url_traitement, {}, format="json")
        second_traitement = self.client.post(url_traitement, {}, format="json")
        self.assertEqual(premier_traitement.status_code, status.HTTP_200_OK)
        self.assertEqual(
            premier_traitement.data["resultat_serveur"],
            second_traitement.data["resultat_serveur"],
        )
        self.assertEqual(Personne.objects.filter(nom="Ali").count(), 1)

    def test_traiter_operation_demande(self):
        personne = Personne.objects.create(nom="Adam", prenoms="Yara")
        identifiant = uuid.uuid4()
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(identifiant),
                "campagne": self.campagne.pk,
                "type_operation": "DEMANDE",
                "donnees": {
                    "personne": personne.pk,
                    "type_carte": self.campagne.type_carte_id,
                    "origine": "CAMPAGNE",
                    "motif": "PREMIERE_DELIVRANCE",
                },
            },
            format="json",
        )
        reponse = self.client.post(
            reverse("synchronisation-traiter", args=[reception.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        demande = DemandeCarte.objects.get(pk=reponse.data["resultat_serveur"]["id"])
        self.assertEqual(demande.personne, personne)
        self.assertEqual(demande.statut, DemandeCarte.Statut.EN_ATTENTE_CONTROLE)
        self.assertEqual(demande.source_collecte, DemandeCarte.SourceCollecte.MOBILE)

    def test_recevoir_operations_en_lot(self):
        identifiant = uuid.uuid4()
        reponse = self.client.post(
            reverse("synchronisation-batch"),
            {
                "operations": [
                    {
                        "identifiant_operation": str(identifiant),
                        "campagne": self.campagne.pk,
                        "type_operation": "PERSONNE",
                        "donnees": {"nom": "Moussa", "prenoms": "Ali"},
                    },
                    {
                        "identifiant_operation": str(uuid.uuid4()),
                        "campagne": self.campagne.pk,
                        "type_operation": "PERSONNE",
                        "donnees": {"nom": "Fatime", "prenoms": "Amina"},
                    },
                ],
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(len(reponse.data["operations"]), 2)
        self.assertTrue(all(item["accepte"] for item in reponse.data["operations"]))

    def test_traiter_personne_par_identite_exacte_sans_doublon(self):
        premiere = Personne.objects.create(
            nom="Diallo",
            prenoms="Mariam",
            date_naissance="2004-02-10",
        )
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {
                    "nom": "Diallo",
                    "prenoms": "Mariam",
                    "date_naissance": "2004-02-10",
                },
            },
            format="json",
        )
        reponse = self.client.post(
            reverse("synchronisation-traiter", args=[reception.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(Personne.objects.count(), 1)
        self.assertEqual(reponse.data["resultat_serveur"]["id"], premiere.pk)
