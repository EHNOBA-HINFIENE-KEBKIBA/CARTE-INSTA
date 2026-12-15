from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import User


class PeutGererParametres(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method in SAFE_METHODS:
            return True
        return request.user.role == User.Role.SUPER_ADMIN
