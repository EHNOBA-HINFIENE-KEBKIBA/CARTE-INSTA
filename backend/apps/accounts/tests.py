from django.test import TestCase

# Create your tests here.
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase


class AccountApiTests(APITestCase):
    def setUp(self):
        self.User = get_user_model()
        self.super_admin = self.User.objects.create_superuser(
            email="admin@example.com",
            password="MotDePasseTresSolide!2026",
            role=self.User.Role.SUPER_ADMIN,
        )
        self.agent = self.User.objects.create_user(
            email="agent@example.com",
            password="MotDePasseTresSolide!2026",
            role=self.User.Role.AGENT,
        )

    def authenticate(self, user):
        login = self.client.post(
            reverse("auth-login"),
            {"email": user.email, "password": "MotDePasseTresSolide!2026"},
            format="json",
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {login.data['access']}"
        )

    def test_login_rejects_disabled_account(self):
        self.agent.account_status = self.User.AccountStatus.DISABLED
        self.agent.is_active = False
        self.agent.save(update_fields=("account_status", "is_active"))

        response = self.client.post(
            reverse("auth-login"),
            {"email": self.agent.email, "password": "MotDePasseTresSolide!2026"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_blacklists_refresh_token(self):
        login = self.client.post(
            reverse("auth-login"),
            {"email": self.agent.email, "password": "MotDePasseTresSolide!2026"},
            format="json",
        )

        response = self.client.post(
            reverse("auth-logout"),
            {"refresh": login.data["refresh"]},
            format="json",
        )
        refresh = self.client.post(
            reverse("auth-refresh"),
            {"refresh": login.data["refresh"]},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(refresh.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_rejects_invalid_refresh_token(self):
        response = self.client.post(
            reverse("auth-logout"),
            {"refresh": "jeton-invalide"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_agent_cannot_create_user(self):
        self.authenticate(self.agent)

        response = self.client.post(
            reverse("user-list"),
            {
                "email": "nouveau@example.com",
                "password": "MotDePasseTresSolide!2026",
                "role": self.User.Role.ADMIN,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_super_admin_can_create_user(self):
        self.authenticate(self.super_admin)

        response = self.client.post(
            reverse("user-list"),
            {
                "email": "nouveau@example.com",
                "password": "MotDePasseTresSolide!2026",
                "first_name": "Nouveau",
                "last_name": "Utilisateur",
                "role": self.User.Role.ADMIN,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            self.User.objects.filter(email="nouveau@example.com").exists()
        )
