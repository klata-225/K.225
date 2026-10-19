from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from compte.viewsets.otp_viewset import OTPViewSet
from compte.viewsets.compte_viewset import ConsentementView, DeconnexionView, ProfilView

router = DefaultRouter()
router.register(r'otp', OTPViewSet, basename='otp')

urlpatterns = [
    path('', include(router.urls)),
    path('profil/', ProfilView.as_view(), name='profil'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token-refresh'),
    path('deconnexion/', DeconnexionView.as_view(), name='deconnexion'),
    path('consentement/', ConsentementView.as_view(), name='consentement'),
]
