from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.demandes.models import DemandeCarte
from apps.notifications.models import Notification
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte


class ValidationApiTests(APITestCase):
    def setUp(self):
        modele = get_user_model()
        self.agent = modele.objects.create_user(
            email="collecteur.validation@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.controleur = modele.objects.create_user(
            email="controleur@example.com",
            password="MotDePasseTresSolide!2026",
            role=modele.Role.CONTROLEUR,
        )
        self.personne = Personne.objects.create(nom="Moussa", prenoms="Aïcha")
        self.type_carte = TypeCarte.objects.create(nom="Étudiant", code="ETUDIANT")
        self.demande = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.AGENT,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            agent_responsable=self.agent,
            statut=DemandeCarte.Statut.SOUMISE,
        )

    def test_agent_sans_role_controleur_ne_peut_pas_controler(self):
        self.client.force_authenticate(self.agent)
        reponse = self.client.post(
            reverse("controle-list"),
            {
                "demande": self.demande.pk,
                "decision": "ACCEPTEE",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)

    def test_controle_accepte_met_a_jour_demande(self):
        self.client.force_authenticate(self.controleur)
        reponse = self.client.post(
            reverse("controle-list"),
            {
                "demande": self.demande.pk,
                "decision": "ACCEPTEE",
                "commentaire": "Informations vérifiées",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.statut, DemandeCarte.Statut.CONTROLEE)
        self.assertTrue(
            Notification.objects.filter(utilisateur=self.agent).exists()
        )

    def test_responsable_valide_apres_controle_interne(self):
        responsable = get_user_model().objects.create_user(
            email="responsable@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.RESPONSABLE_VALIDATION,
        )
        self.demande.statut = DemandeCarte.Statut.CONTROLEE
        self.demande.save(update_fields=("statut",))
        self.client.force_authenticate(responsable)
        reponse = self.client.post(
            reverse("validation-finale-list"),
            {
                "demande": self.demande.pk,
                "decision": "VALIDEE",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.demande.refresh_from_db()
        self.assertEqual(self.demande.statut, DemandeCarte.Statut.VALIDEE)
        self.assertTrue(
            Notification.objects.filter(utilisateur=self.agent).exists()
        )

    def test_controle_accepte_sans_agent_responsable(self):
        demande_publique = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.CAMPAGNE,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            source_collecte=DemandeCarte.SourceCollecte.WEB_PUBLIC,
            agent_responsable=None,
            statut=DemandeCarte.Statut.EN_ATTENTE_CONTROLE,
        )
        self.client.force_authenticate(self.controleur)
        reponse = self.client.post(
            reverse("controle-list"),
            {
                "demande": demande_publique.pk,
                "decision": "ACCEPTEE",
                "commentaire": "",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        demande_publique.refresh_from_db()
        self.assertEqual(demande_publique.statut, DemandeCarte.Statut.CONTROLEE)
        self.assertEqual(Notification.objects.count(), 0)

    def test_validation_finale_sans_agent_responsable(self):
        responsable = get_user_model().objects.create_user(
            email="responsable.public@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.RESPONSABLE_VALIDATION,
        )
        demande_publique = DemandeCarte.objects.create(
            personne=self.personne,
            type_carte=self.type_carte,
            origine=DemandeCarte.Origine.CAMPAGNE,
            motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            source_collecte=DemandeCarte.SourceCollecte.WEB_PUBLIC,
            agent_responsable=None,
            statut=DemandeCarte.Statut.CONTROLEE,
        )
        self.client.force_authenticate(responsable)
        reponse = self.client.post(
            reverse("validation-finale-list"),
            {
                "demande": demande_publique.pk,
                "decision": "VALIDEE",
                "commentaire": "",
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        demande_publique.refresh_from_db()
        self.assertEqual(demande_publique.statut, DemandeCarte.Statut.VALIDEE)
        self.assertEqual(Notification.objects.count(), 0)
