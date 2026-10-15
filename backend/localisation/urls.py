from django.urls import path, include
from rest_framework.routers import DefaultRouter

from localisation.viewsets import (
    DepartementListView,
    DistrictListView,
    LieuxView,
    PaysListView,
    RegionListView,
    SousPrefectureListView,
    VilleViewSet,
)

router = DefaultRouter()
router.register(r'villes', VilleViewSet, basename='ville')

urlpatterns = [
    path('pays/', PaysListView.as_view(), name='pays'),
    path('districts/', DistrictListView.as_view(), name='districts'),
    path('regions/', RegionListView.as_view(), name='regions'),
    path('departements/', DepartementListView.as_view(), name='departements'),
    path('sous-prefectures/', SousPrefectureListView.as_view(), name='sous-prefectures'),
    path('lieux/', LieuxView.as_view(), name='lieux'),
    path('', include(router.urls)),
]
