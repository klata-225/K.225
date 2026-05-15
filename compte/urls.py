from django.urls import path, include
from rest_framework.routers import DefaultRouter
from compte.viewsets.otp_viewset import OTPViewSet
from compte.viewsets.compte_viewset import CompteViewSet

router = DefaultRouter()

router.register(r'otp', OTPViewSet, basename='otp')
router.register(r'profil', CompteViewSet, basename='profil')

urlpatterns = [
    path('', include(router.urls)),
]