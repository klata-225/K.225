from django.contrib import admin

from localisation.models import Commune, JourFerie, Ville


class CommuneInline(admin.TabularInline):
    model = Commune
    extra = 0
    fields = ['nom', 'latitude', 'longitude', 'active']


@admin.register(Ville)
class VilleAdmin(admin.ModelAdmin):
    """Activer `service_disponible` pour ouvrir KLATA dans une nouvelle ville."""
    list_display = ['nom', 'district', 'region', 'population', 'service_disponible', 'active']
    list_filter = ['service_disponible', 'district']
    search_fields = ['nom', 'region', 'district']
    readonly_fields = ['slug', 'osm_id']
    inlines = [CommuneInline]


@admin.register(JourFerie)
class JourFerieAdmin(admin.ModelAdmin):
    """
    Les fêtes musulmanes (Aïd el-Fitr, Tabaski, Maouloud, lendemain de la Nuit
    du Destin) sont à ajouter ici dès leur annonce officielle.
    """
    list_display = ['date', 'libelle']
    list_filter = ['date']
    search_fields = ['libelle']
