from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Notification


class NotificationsApiTests(APITestCase):
    def setUp(self):
        modele = get_user_model()
        self.utilisateur = modele.objects.create_user(
            email="notifications@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.autre = modele.objects.create_user(
            email="autre.notifications@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.notification = Notification.objects.create(
            utilisateur=self.utilisateur,
            titre="Demande à contrôler",
            message="Une nouvelle demande est en attente.",
        )
        self.client.force_authenticate(self.utilisateur)

    def test_utilisateur_ne_voit_que_ses_notifications(self):
        Notification.objects.create(
            utilisateur=self.autre,
            titre="Privé",
            message="Notification d'un autre compte.",
        )
        reponse = self.client.get(reverse("notification-list"))
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(reponse.data["count"], 1)

    def test_marquer_notification_lue(self):
        reponse = self.client.patch(
            reverse("notification-detail", args=[self.notification.pk]),
            {"lue": True},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.notification.refresh_from_db()
        self.assertTrue(self.notification.lue)
        self.assertIsNotNone(self.notification.lue_le)
