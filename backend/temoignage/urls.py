from django.urls import path, include
from rest_framework.routers import DefaultRouter

from temoignage.views import TemoignageViewSet

router = DefaultRouter()
router.register(r'', TemoignageViewSet, basename='temoignage')

urlpatterns = [
    path('', include(router.urls)),
]
