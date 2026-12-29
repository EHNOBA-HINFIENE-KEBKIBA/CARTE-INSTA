"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from config.r2_diagnostics import R2DiagnosticView


urlpatterns = [
    path('admin/', admin.site.urls),
    path("api/", include("apps.accounts.urls")),
    path("api/", include("apps.personnes.urls")),
    path("api/", include("apps.structures.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/", include("apps.types_cartes.urls")),
    path("api/", include("apps.campagnes.urls")),
    path("api/", include("apps.demandes.urls")),
    path("api/", include("apps.attributions.urls")),
    path("api/", include("apps.production.urls")),
    path("api/", include("apps.delivrance.urls")),
    path("api/", include("apps.collecte.urls")),
    path("api/", include("apps.validation.urls")),
    path("api/", include("apps.fichiers.urls")),
    path("api/", include("apps.audit.urls")),
    path("api/", include("apps.exports.urls")),
    path("api/", include("apps.rapports.urls")),
    path("api/", include("apps.notifications.urls")),
    path("api/", include("apps.parametres.urls")),
    path("api/", include("apps.importations.urls")),
    path(
        "api/internal/r2-check/",
         R2DiagnosticView.as_view(),
         name="r2-diagnostic",),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
