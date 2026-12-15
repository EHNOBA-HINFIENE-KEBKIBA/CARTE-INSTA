from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from .models import JournalActivite


class JournalApiMiddleware:
    methodes_modification = {"POST", "PUT", "PATCH", "DELETE"}

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if (
            request.path.startswith("/api/")
            and not request.path.startswith("/api/journal/")
            and request.method in self.methodes_modification
        ):
            utilisateur = getattr(request, "user", None)
            if not getattr(utilisateur, "is_authenticated", False):
                utilisateur = self._utilisateur_du_jeton(request)
            adresse_ip = self._adresse_ip(request)
            JournalActivite.objects.create(
                utilisateur=utilisateur if getattr(utilisateur, "is_authenticated", False) else None,
                action=request.method,
                chemin=request.path[:500],
                code_reponse=response.status_code,
                adresse_ip=adresse_ip,
            )
        return response

    @staticmethod
    def _utilisateur_du_jeton(request):
        autorisation = request.META.get("HTTP_AUTHORIZATION", "")
        parties = autorisation.split()
        if len(parties) != 2 or parties[0].lower() != "bearer":
            return None
        try:
            jeton = AccessToken(parties[1])
        except TokenError:
            return None
        from django.contrib.auth import get_user_model

        return get_user_model().objects.filter(pk=jeton.get("user_id")).first()

    @staticmethod
    def _adresse_ip(request):
        return request.META.get("REMOTE_ADDR")
