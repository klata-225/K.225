from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from base.throttles import LecturePubliqueThrottle
from localisation.models import Commune, Departement, District, Pays, Region, SousPrefecture, Ville
from localisation.models.decoupage import cle_recherche
from localisation.serializers import (
    DepartementSerializer,
    DistrictSerializer,
    PaysSerializer,
    RegionSerializer,
    SousPrefectureSerializer,
    VilleDetailSerializer,
    VilleSerializer,
)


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


class ListePubliqueView(generics.ListAPIView):
    """Liste de référence publique, non paginée ; `filtres` : paramètre de requête → champ (identifiant)."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LecturePubliqueThrottle]
    pagination_class = None
    filtres = {}

    def get_queryset(self):
        queryset = self.queryset.all()
        if getattr(self, 'swagger_fake_view', False) or self.request is None:
            return queryset
        for parametre, champ in self.filtres.items():
            valeur = self.request.query_params.get(parametre)
            if valeur in (None, ''):
                continue
            if not valeur.isdigit():
                raise ValidationError({parametre: "Indiquez un identifiant numérique."})
            queryset = queryset.filter(**{champ: int(valeur)})
        return queryset


class PaysListView(ListePubliqueView):
    """Pays (ISO 3166-1), triés par nom : code alpha-2, code alpha-3 et nom français."""
    queryset = Pays.objects.order_by('nom')
    serializer_class = PaysSerializer


class DistrictListView(ListePubliqueView):
    """Les 14 districts, dont les districts autonomes d'Abidjan et de Yamoussoukro."""
    queryset = District.objects.filter(active=True)
    serializer_class = DistrictSerializer


class RegionListView(ListePubliqueView):
    """Régions ; `?district=<id>`."""
    queryset = Region.objects.filter(active=True)
    serializer_class = RegionSerializer
    filtres = {'district': 'district_id'}


class DepartementListView(ListePubliqueView):
    """
    Départements ; `?region=<id>` ou `?district=<id>`. Ceux des districts
    autonomes (Abidjan, Yamoussoukro) n'ont pas de région : `region` vaut null,
    on les obtient par `?district=`.
    """
    queryset = Departement.objects.filter(active=True)
    serializer_class = DepartementSerializer
    filtres = {'region': 'region_id', 'district': 'district_id'}


class SousPrefectureListView(ListePubliqueView):
    """Sous-préfectures, et communes pour le district d'Abidjan ; `?departement=<id>`."""
    queryset = SousPrefecture.objects.filter(active=True)
    serializer_class = SousPrefectureSerializer
    filtres = {'departement': 'departement_id'}


class LieuxView(APIView):
    """
    Autocomplétion d'un lieu ivoirien (lieu de naissance) : `?q=` d'au moins
    2 caractères, sans tenir compte des accents ni de la casse. 20 résultats
    au plus : les villes d'abord, puis les communes, puis les sous-préfectures ;
    dans chaque groupe, les noms qui commencent par le texte saisi passent devant
    (puis, pour les villes, les plus peuplées).
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LecturePubliqueThrottle]
    LIMITE = 20
    CANDIDATS = 200  # triés ensuite : les noms qui commencent par le texte saisi d'abord

    @staticmethod
    def _lieu(type_lieu, objet, region, precision):
        libelle = objet.nom if not precision or precision == objet.nom else f"{objet.nom} ({precision})"
        return {'type': type_lieu, 'id': objet.pk, 'nom': objet.nom, 'libelle': libelle, 'region': region}

    def get(self, request):
        cle = cle_recherche(request.query_params.get('q', ''))
        if len(cle.replace('-', '')) < 2:
            return Response([])

        def trier(objets, cle_objet):
            # Début du nom d'abord ; parmi les villes, les plus peuplées (« boua » : Bouaké avant Bouaflé)
            return sorted(objets, key=lambda o: (
                not cle_objet(o).startswith(cle), -(getattr(o, 'population', None) or 0), o.nom,
            ))

        villes = trier(
            Ville.objects.filter(active=True, slug__contains=cle)
            .select_related('departement__region', 'departement__district')[:self.CANDIDATS],
            lambda v: v.slug,
        )
        communes = trier(
            Commune.objects.filter(active=True, nom_recherche__contains=cle)
            .select_related('district', 'ville')[:self.CANDIDATS],
            lambda c: c.nom_recherche,
        )
        sous_prefectures = trier(
            SousPrefecture.objects.filter(active=True, nom_recherche__contains=cle)
            .select_related('departement__region', 'departement__district')[:self.CANDIDATS],
            lambda s: s.nom_recherche,
        )

        lieux = []
        for ville in villes:
            departement = ville.departement
            region = (departement.region.nom if departement and departement.region else ville.region) or None
            district = departement.district.nom if departement else ville.district
            lieux.append(self._lieu('ville', ville, region, region or district))
        for commune in communes:
            district = commune.district.nom if commune.district else commune.ville.nom
            lieux.append(self._lieu('commune', commune, None, district))
        for sp in sous_prefectures:
            region = sp.departement.region.nom if sp.departement.region else None
            lieux.append(self._lieu('sous_prefecture', sp, region, region or sp.departement.district.nom))

        # Une ville et sa sous-préfecture homonyme (« Bouaké (Gbêkê) ») ne s'affichent qu'une fois
        vus, resultats = set(), []
        for lieu in lieux:
            libelle = cle_recherche(lieu['libelle'])
            if libelle not in vus:
                vus.add(libelle)
                resultats.append(lieu)
        return Response(resultats[:self.LIMITE])
