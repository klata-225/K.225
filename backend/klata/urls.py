"""
Routage principal de KLATA.

- /admin/        : administration Django (chemin réglé par ADMIN_URL, autre que admin/ en production)
- /api/v1/       : API REST, version 1 (voir api/urls.py)
- /api/v1/docs/  : documentation Swagger (si SWAGGER_ENABLED)
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path('api/v1/', include('api.urls')),
]

if settings.SWAGGER_ENABLED:
    from base.swagger import INFO
    from drf_yasg.views import get_schema_view
    from rest_framework import permissions

    schema_view = get_schema_view(
        INFO,
        public=True,
        permission_classes=[permissions.AllowAny],
    )
    urlpatterns += [
        path('api/v1/docs/', schema_view.with_ui('swagger', cache_timeout=0), name='swagger-ui'),
        re_path(r'^api/v1/schema(?P<format>\.json|\.yaml)$', schema_view.without_ui(cache_timeout=0), name='schema'),
    ]

# En développement uniquement (static() ne renvoie rien si DEBUG=False)
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
