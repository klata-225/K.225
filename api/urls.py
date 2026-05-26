from django.urls import path, include

urlpatterns = [
    path('document/', include('document.urls')),
    path('compte/', include('compte.urls')),
    path('transaction/', include('transaction.urls')),  # ← ajoute
        path('notification/', include('notification.urls')),  # ← ajoute

]