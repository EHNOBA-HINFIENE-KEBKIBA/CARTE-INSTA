from rest_framework.permissions import BasePermission

from apps.accounts.models import User


class PeutExporter(BasePermission):
    roles_autorises = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.RESPONSABLE_PRODUCTION,
    }

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in self.roles_autorises
        )
