from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline

from localisation.models import Commune, Departement, District, JourFerie, Pays, Region, SousPrefecture, Ville


class CommuneInline(TabularInline):
    model = Commune
    extra = 0
    fields = ['nom', 'latitude', 'longitude', 'active']


@admin.register(Ville)
class VilleAdmin(ModelAdmin):
    """Activer `service_disponible` pour ouvrir KLATA dans une nouvelle ville."""
    list_display = ['nom', 'district', 'region', 'departement', 'population', 'service_disponible', 'active']
    list_filter = ['service_disponible', 'district']
    search_fields = ['nom', 'region', 'district', 'departement__nom']
    readonly_fields = ['slug', 'osm_id']
    autocomplete_fields = ['departement']
    inlines = [CommuneInline]


@admin.register(JourFerie)
class JourFerieAdmin(ModelAdmin):
    """
    Les fêtes musulmanes (Aïd el-Fitr, Tabaski, Maouloud, lendemain de la Nuit
    du Destin) sont à ajouter ici dès leur annonce officielle.
    """
    list_display = ['date', 'libelle']
    list_filter = ['date']
    search_fields = ['libelle']


class ReferentielAdmin(ModelAdmin):
    """Référentiel chargé par migration (sources : localisation/data/) : consultation et recherche seulement."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Pays)
class PaysAdmin(ReferentielAdmin):
    list_display = ['nom', 'code', 'code_alpha3']
    search_fields = ['nom', 'code', 'code_alpha3']


@admin.register(District)
class DistrictAdmin(ReferentielAdmin):
    list_display = ['nom', 'autonome', 'code_iso', 'osm_id']
    list_filter = ['autonome']
    search_fields = ['nom']


@admin.register(Region)
class RegionAdmin(ReferentielAdmin):
    list_display = ['nom', 'district', 'osm_id']
    list_filter = ['district']
    search_fields = ['nom', 'district__nom']


@admin.register(Departement)
class DepartementAdmin(ReferentielAdmin):
    list_display = ['nom', 'region', 'district', 'osm_id']
    list_filter = ['district', 'region']
    search_fields = ['nom', 'region__nom', 'district__nom']


@admin.register(SousPrefecture)
class SousPrefectureAdmin(ReferentielAdmin):
    list_display = ['nom', 'type', 'departement', 'osm_id']
    list_filter = ['type', 'departement__district']
    search_fields = ['nom', 'nom_recherche', 'departement__nom']
