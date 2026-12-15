from django.urls import path, include

from api.fichiers import FichierPriveView
from api.sante import SanteView
from api.supervision import SupervisionView
from api.taches import TachesView

urlpatterns = [
    path('document/', include('document.urls')),
    path('compte/', include('compte.urls')),
    path('transaction/', include('transaction.urls')),
    path('notification/', include('notification.urls')),
    path('commissariat/', include('commissariat.urls')),
    path('localisation/', include('localisation.urls')),
    path('temoignages/', include('temoignage.urls')),
    path('supervision/', SupervisionView.as_view(), name='supervision'),
    path('sante/', SanteView.as_view(), name='sante'),
    path('fichiers/<str:jeton>/', FichierPriveView.as_view(), name='fichier-prive'),
    path('taches/', TachesView.as_view(), name='taches'),
]
