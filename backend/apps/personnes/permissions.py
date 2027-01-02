from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import User
from .access import campagne_affectee_pour_requete


class PersonnePermission(BasePermission):
    def has_permission(self, request, view):
        utilisateur = request.user
        if not utilisateur or not utilisateur.is_authenticated:
            return False
        if utilisateur.role != User.Role.AGENT:
            return True
        if (
            not utilisateur.is_active
            or utilisateur.account_status != User.AccountStatus.ACTIVE
            or campagne_affectee_pour_requete(request) is None
        ):
            return False
        if request.method in SAFE_METHODS:
            return True
        return request.method in ("POST", "PATCH")
