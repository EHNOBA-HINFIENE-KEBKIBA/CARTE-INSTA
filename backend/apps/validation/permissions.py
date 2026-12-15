from rest_framework.permissions import BasePermission

from apps.accounts.models import User


class PeutControler(BasePermission):
    roles_autorises = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.CONTROLEUR,
    }

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in self.roles_autorises
        )


class PeutValiderFinalement(BasePermission):
    roles_autorises = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.RESPONSABLE_VALIDATION,
    }

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in self.roles_autorises
        )
