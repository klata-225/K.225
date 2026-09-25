from django.urls import path, include

urlpatterns = [
    path('document/', include('document.urls')),
    path('compte/', include('compte.urls')),
    path('transaction/', include('transaction.urls')),
    path('notification/', include('notification.urls')),
    path('commissariat/', include('commissariat.urls')),
    path('localisation/', include('localisation.urls')),
    path('temoignages/', include('temoignage.urls')),
]
