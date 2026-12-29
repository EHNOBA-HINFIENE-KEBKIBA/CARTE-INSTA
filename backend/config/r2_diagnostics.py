from uuid import uuid4

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User


class IsAdminOrSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in {
                User.Role.ADMIN,
                User.Role.SUPER_ADMIN,
            }
        )


class R2DiagnosticView(APIView):
    permission_classes = [IsAdminOrSuperAdmin]

    def post(self, request):
        storage = default_storage
        backend = (
            f"{storage.__class__.__module__}."
            f"{storage.__class__.__name__}"
        )

        # Ne pas effectuer le test si R2 n'est pas le stockage actif.
        if not backend.startswith("storages.backends.s3."):
            return Response(
                {
                    "ok": False,
                    "storage_backend": backend,
                    "error": "R2_NOT_ACTIVE",
                },
                status=503,
            )

        key = f"r2-diagnostics/test-{uuid4().hex}.txt"
        payload = b"CARTE-INSTA R2 production diagnostic OK"
        saved_name = None

        try:
            saved_name = storage.save(key, ContentFile(payload))

            write_ok = storage.exists(saved_name)
            if not write_ok:
                raise RuntimeError("WRITE_CHECK_FAILED")

            with storage.open(saved_name, "rb") as file:
                read_ok = file.read() == payload

            if not read_ok:
                raise RuntimeError("READ_CHECK_FAILED")

            storage.delete(saved_name)
            deleted_ok = not storage.exists(saved_name)

            if not deleted_ok:
                raise RuntimeError("DELETE_CHECK_FAILED")

            return Response({
                "ok": True,
                "storage_backend": backend,
                "write": True,
                "read": True,
                "delete": True,
            })

        except Exception as exc:
            if saved_name:
                try:
                    storage.delete(saved_name)
                except Exception:
                    pass

            return Response(
                {
                    "ok": False,
                    "storage_backend": backend,
                    "error": type(exc).__name__,
                },
                status=503,
            )
