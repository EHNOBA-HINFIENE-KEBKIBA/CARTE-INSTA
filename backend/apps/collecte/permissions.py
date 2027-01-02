from rest_framework.permissions import BasePermission

from apps.accounts.models import User


class AgentCollectePermission(BasePermission):
    def has_permission(self, request, view):
        utilisateur = request.user
        return bool(
            utilisateur
            and utilisateur.is_authenticated
            and utilisateur.is_active
            and utilisateur.account_status == User.AccountStatus.ACTIVE
            and utilisateur.role == User.Role.AGENT
        )
