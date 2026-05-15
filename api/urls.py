from django.urls import path, include

urlpatterns = [
    path('document/', include('document.urls')),
    path('compte/', include('compte.urls')),  # ← ajoute
]