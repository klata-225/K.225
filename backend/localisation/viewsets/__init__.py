from django.shortcuts import get_object_or_404
from rest_framework import permissions, viewsets

from localisation.models import Ville
from localisation.serializers import VilleDetailSerializer, VilleSerializer


class VilleViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Villes de Côte d'Ivoire (publique). `?disponible=1` : seulement celles où
    KLATA fonctionne. Le détail (par id ou slug) inclut les communes.
    """
    permission_classes = [permissions.AllowAny]
    pagination_class = None
    lookup_value_regex = '[^/]+'

    def get_queryset(self):
        queryset = Ville.objects.filter(active=True)
        if getattr(self, 'swagger_fake_view', False) or self.request is None:
            return queryset
        if self.request.query_params.get('disponible') in ('1', 'true', 'oui'):
            queryset = queryset.filter(service_disponible=True)
        if self.action == 'retrieve':
            queryset = queryset.prefetch_related('communes')
        return queryset

    def get_serializer_class(self):
        return VilleDetailSerializer if self.action == 'retrieve' else VilleSerializer

    def get_object(self):
        valeur = self.kwargs['pk']
        filtre = {'pk': valeur} if str(valeur).isdigit() else {'slug': valeur}
        return get_object_or_404(self.get_queryset(), **filtre)
