from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import (
    AllowAny,
    BasePermission,
    IsAuthenticated,
    SAFE_METHODS,
)
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenViewBase
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from .models import User
from .serializers import (
    AccountTokenSerializer,
    CreateUserSerializer,
    LogoutSerializer,
    ResetUserPasswordSerializer,
    UserSerializer,
)

class CanManageAccountsOrListAgents(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role == User.Role.SUPER_ADMIN:
            return True
        return (
            request.user.role == User.Role.ADMIN
            and request.method in SAFE_METHODS
            and request.query_params.get("role") == User.Role.AGENT
        )


class AccountTokenView(TokenViewBase):
    serializer_class = AccountTokenSerializer


class AccountLogoutView(APIView):
    permission_classes = (AllowAny,)

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.validated_data["refresh"].blacklist()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CurrentUserView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("email")
    permission_classes = (CanManageAccountsOrListAgents,)

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == User.Role.ADMIN:
            return queryset.filter(
                role=User.Role.AGENT,
                account_status=User.AccountStatus.ACTIVE,
                is_active=True,
            )
        requested_role = self.request.query_params.get("role")
        if requested_role in User.Role.values:
            return queryset.filter(role=requested_role)
        return queryset

    def get_serializer_class(self):
        if self.action == "create":
            return CreateUserSerializer
        if self.action == "reset_password":
            return ResetUserPasswordSerializer
        return UserSerializer

    @action(detail=True, methods=("post",), url_path="reset-password")
    def reset_password(self, request, pk=None):
        user = self.get_object()
        serializer = self.get_serializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=("password",))
        for token in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=token)
        return Response(UserSerializer(user).data)

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        user.account_status = User.AccountStatus.DISABLED
        user.is_active = False
        user.save(update_fields=("account_status", "is_active"))
        return Response(status=status.HTTP_204_NO_CONTENT)
