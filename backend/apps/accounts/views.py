from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenViewBase

from .models import User
from .permissions import IsSuperAdmin
from .serializers import AccountTokenSerializer, CreateUserSerializer, UserSerializer


class AccountTokenView(TokenViewBase):
    serializer_class = AccountTokenSerializer


class CurrentUserView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("email")
    permission_classes = (IsSuperAdmin,)

    def get_serializer_class(self):
        if self.action == "create":
            return CreateUserSerializer
        return UserSerializer

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        user.account_status = User.AccountStatus.DISABLED
        user.is_active = False
        user.save(update_fields=("account_status", "is_active"))
        return Response(status=status.HTTP_204_NO_CONTENT)
