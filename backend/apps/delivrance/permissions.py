
from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import User


class PeutGererDelivrance(BasePermission):
    """
    Réserve la consultation et les opérations de délivrance
    aux administrateurs et aux agents de délivrance.
    """

    roles_autorises = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.AGENT_DELIVRANCE,
    }

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.role not in self.roles_autorises:
            return False

        if request.method in SAFE_METHODS:
            return True

        return request.method == "POST"
