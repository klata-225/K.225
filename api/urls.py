from django.urls import path, include

urlpatterns = [
    path('document/', include('document.urls')),
    # demain on ajoutera :
    # path('compte/', include('compte.urls')),
    # path('commissariat/', include('commissariat.urls')),
    # path('matching/', include('matching.urls')),
    # path('transaction/', include('transaction.urls')),
]