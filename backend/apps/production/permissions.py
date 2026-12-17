
from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import User


class PeutGererProduction(BasePermission):
    """
    Accès réservé aux administrateurs et au responsable
    de production.
    """

    roles_autorises = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.RESPONSABLE_PRODUCTION,
    }

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.role not in self.roles_autorises:
            return False

        if request.method in SAFE_METHODS:
            return True

        return request.method in ("POST", "PATCH")
