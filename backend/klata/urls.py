"""
Routage principal de KLATA.

- /admin/        : administration Django (chemin réglé par ADMIN_URL, autre que admin/ en production)
- /api/v1/       : API REST, version 1 (voir api/urls.py)
- /api/v1/docs/  : documentation Swagger (si SWAGGER_ENABLED)

Aucun /media/ : les fichiers envoyés ne sont servis que par lien signé
(/api/v1/fichiers/<jeton>/, voir base/fichiers.py), en développement comme en production.
"""
from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path

urlpatterns = [
    # Pages de section du back-office (design validé), avant l'admin Django
    path(settings.ADMIN_URL + 'klata/', include('klata.backoffice')),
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
