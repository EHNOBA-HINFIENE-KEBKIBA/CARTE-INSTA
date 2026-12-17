
from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import User


class PeutControler(BasePermission):
    """
    Autorise les administrateurs et contrôleurs à consulter
    les contrôles et à effectuer les opérations prévues.
    """

    roles_autorises = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.CONTROLEUR,
    }

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.role not in self.roles_autorises:
            return False

        # Consultation autorisée.
        if request.method in SAFE_METHODS:
            return True

        # Création, nécessaire pour enregistrer un contrôle.
        if request.method == "POST":
            return True

        # Modification autorisée uniquement pour le suivi
        # des corrections, selon les méthodes du ViewSet.
        if request.method in ("PUT", "PATCH"):
            return view.__class__.__name__ == "CorrectionDemandeViewSet"

        # Suppression interdite.
        return False


class PeutValiderFinalement(BasePermission):
    """
    Autorise les administrateurs et responsables de validation
    à consulter et enregistrer les validations finales.
    """

    roles_autorises = {
        User.Role.SUPER_ADMIN,
        User.Role.ADMIN,
        User.Role.RESPONSABLE_VALIDATION,
    }

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.role not in self.roles_autorises:
            return False

        if request.method in SAFE_METHODS:
            return True

        # Une validation finale est enregistrée, pas modifiée
        # ni supprimée après sa création.
        return request.method == "POST"
