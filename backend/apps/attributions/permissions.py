
from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import User


class PeutGererAttribution(BasePermission):

    roles_lecture = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.RESPONSABLE_PRODUCTION,
        User.Role.AGENT_DELIVRANCE,
    }

    roles_ecriture = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
    }

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        role = request.user.role

        if request.method in SAFE_METHODS:
            return role in self.roles_lecture

        return (
            role in self.roles_ecriture
            and request.method in ("POST", "PATCH")
        )
