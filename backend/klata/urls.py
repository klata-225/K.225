"""
Routage principal de KLATA.

- /admin/     : administration Django
- /api/       : API REST (voir api/urls.py)
- /api/docs/  : documentation Swagger (si SWAGGER_ENABLED)
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('api.urls')),
]

if settings.SWAGGER_ENABLED:
    from drf_yasg import openapi
    from drf_yasg.views import get_schema_view
    from rest_framework import permissions

    schema_view = get_schema_view(
        openapi.Info(title="KLATA API", default_version='v1',
                     description="API de récupération de documents perdus"),
        public=True,
        permission_classes=[permissions.AllowAny],
    )
    urlpatterns += [
        path('api/docs/', schema_view.with_ui('swagger', cache_timeout=0), name='swagger-ui'),
        re_path(r'^api/schema(?P<format>\.json|\.yaml)$', schema_view.without_ui(cache_timeout=0), name='schema'),
    ]

# En développement uniquement (static() ne renvoie rien si DEBUG=False)
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
