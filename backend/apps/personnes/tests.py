from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.campagnes.models import AffectationCampagne, Campagne
from apps.demandes.models import DemandeCarte
from apps.types_cartes.models import TypeCarte
from .models import Personne, PersonneCampagne


class PersonnesApiTests(APITestCase):
    def setUp(self):
        utilisateur_modele = get_user_model()
        self.utilisateur = utilisateur_modele.objects.create_user(
            email="agent.personnes@example.com",
            password="MotDePasseTresSolide!2026",
            role=utilisateur_modele.Role.AGENT,
        )
        self.type_carte = TypeCarte.objects.create(
            nom="Carte de collecte",
            code="CARTE_COLLECTE_PERSONNES",
        )
        self.campagne = Campagne.objects.create(
            nom="Campagne personnes",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        AffectationCampagne.objects.create(
            campagne=self.campagne,
            agent=self.utilisateur,
        )
        self.client.force_authenticate(self.utilisateur)

    def endpoint(self, suffix=""):
        return f"{reverse('personne-list')}{suffix}?campagne={self.campagne.pk}"

    def creer_personne(self, nom, prenoms, **fields):
        response = self.client.post(
            self.endpoint(),
            {"nom": nom, "prenoms": prenoms, **fields},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response.data

    def test_creer_personne_avec_identifiant_interne(self):
        reponse = self.client.post(
            self.endpoint(),
            {
                "nom": "Diallo",
                "prenoms": "Amina",
                "telephone": "23560000000",
                "identifiants": [
                    {
                        "type_identifiant": "MATRICULE_ETUDIANT",
                        "valeur": "ETU-2026-001",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertTrue(reponse.data["identifiant_interne"].startswith("PER-"))
        self.assertEqual(
            reponse.data["identifiants"][0]["valeur"],
            "ETU-2026-001",
        )
        personne = Personne.objects.get(pk=reponse.data["id"])
        self.assertEqual(personne.historique.count(), 1)
        self.assertTrue(
            personne.campagnes_associees.filter(
                campagne=self.campagne,
                nature=PersonneCampagne.Nature.ORIGINE,
                associe_par=self.utilisateur,
            ).exists()
        )
        self.assertRegex(
            personne.identifiant_interne,
            r"^PER-\d{4}-\d{5}$",
        )

    def test_recherche_personne(self):
        self.creer_personne("Moussa", "Fatime")

        reponse = self.client.get(
            reverse("personne-list"),
            {
                "campagne": self.campagne.pk,
                "recherche": "moussa",
            },
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)
        self.assertEqual(reponse.data["results"][0]["nom"], "Moussa")

    def test_doublon_potentiel_affiche_identifiant(self):
        premiere = self.creer_personne(
            "Abakar",
            "Issa",
            date_naissance="2002-03-10",
        )
        deuxieme = self.creer_personne(
            "Abakar",
            "Issa",
            date_naissance="2002-03-10",
        )

        reponse = self.client.get(
            self.endpoint(f"{deuxieme['id']}/"),
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertIn(
            premiere["identifiant_interne"],
            reponse.data["doublons_potentiels"],
        )

    def test_modification_cree_historique(self):
        personne = self.creer_personne("Adam", "Hissein")

        reponse = self.client.patch(
            self.endpoint(f"{personne['id']}/"),
            {"telephone": "23590000000"},
            format="json",
        )

        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        personne_model = Personne.objects.get(pk=personne["id"])
        self.assertEqual(personne_model.telephone, "23590000000")
        self.assertEqual(personne_model.historique.count(), 2)
        historique = personne_model.historique.order_by("-cree_le").first()
        self.assertEqual(historique.action, "MODIFICATION")

    def test_refuser_liste_sans_campagne_ou_campagne_non_affectee(self):
        self.assertEqual(
            self.client.get(reverse("personne-list")).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        autre_campagne = Campagne.objects.create(
            nom="Autre campagne",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        reponse = self.client.get(
            reverse("personne-list"),
            {"campagne": autre_campagne.pk},
        )
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)

    def test_agent_ne_peut_pas_lire_une_personne_hors_de_sa_campagne(self):
        personne = Personne.objects.create(nom="Hors", prenoms="Périmètre")
        reponse = self.client.get(self.endpoint(f"{personne.pk}/"))
        self.assertEqual(reponse.status_code, status.HTTP_404_NOT_FOUND)

    def test_agent_ne_peut_pas_modifier_une_personne_hors_de_sa_campagne(self):
        personne = Personne.objects.create(nom="Hors", prenoms="Périmètre")
        reponse = self.client.patch(
            self.endpoint(f"{personne.pk}/"),
            {"telephone": "23560000000"},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_404_NOT_FOUND)

    def test_personne_legacy_reste_invisible_jusqua_association_admin(self):
        personne = Personne.objects.create(nom="Legacy", prenoms="Sans campagne")
        self.assertEqual(
            self.client.get(self.endpoint(f"{personne.pk}/")).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        administrateur = get_user_model().objects.create_user(
            email="admin.association@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        PersonneCampagne.objects.create(
            personne=personne,
            campagne=self.campagne,
            nature=PersonneCampagne.Nature.REUTILISATION,
            associe_par=administrateur,
        )
        self.assertEqual(
            self.client.get(self.endpoint(f"{personne.pk}/")).status_code,
            status.HTTP_200_OK,
        )

    def test_personne_associee_a_une_autre_campagne_reste_invisible(self):
        autre_campagne = Campagne.objects.create(
            nom="Autre campagne",
            type_carte=self.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
        )
        AffectationCampagne.objects.create(
            campagne=autre_campagne,
            agent=self.utilisateur,
        )
        personne = Personne.objects.create(nom="Autre", prenoms="Campagne")
        PersonneCampagne.objects.create(
            personne=personne,
            campagne=autre_campagne,
            nature=PersonneCampagne.Nature.ORIGINE,
            associe_par=self.utilisateur,
        )

        self.assertEqual(
            self.client.get(self.endpoint(f"{personne.pk}/")).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_agent_peut_lire_une_personne_de_sa_campagne(self):
        personne = Personne.objects.create(nom="Ali", prenoms="Mina")
        DemandeCarte.objects.create(
            personne=personne,
            type_carte=self.type_carte,
            campagne=self.campagne,
            origine=DemandeCarte.Origine.CAMPAGNE,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
        )
        reponse = self.client.get(self.endpoint(f"{personne.pk}/"))
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
