from rest_framework import serializers

from localisation.models import Commune, Departement, District, Pays, Region, SousPrefecture, Ville


class CommuneSerializer(serializers.ModelSerializer):
    class Meta:
        model = Commune
        fields = ['id', 'nom', 'latitude', 'longitude']
        read_only_fields = fields


class VilleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Ville
        fields = [
            'id', 'nom', 'slug', 'district', 'region', 'latitude', 'longitude',
            'population', 'service_disponible', 'departement',
        ]
        read_only_fields = fields


class VilleDetailSerializer(VilleSerializer):
    communes = CommuneSerializer(many=True, read_only=True)

    class Meta(VilleSerializer.Meta):
        fields = VilleSerializer.Meta.fields + ['communes']
        read_only_fields = fields


class PaysSerializer(serializers.ModelSerializer):
    class Meta:
        model = Pays
        fields = ['code', 'code_alpha3', 'nom']
        read_only_fields = fields


class DistrictSerializer(serializers.ModelSerializer):
    class Meta:
        model = District
        fields = ['id', 'nom']
        read_only_fields = fields


class RegionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Region
        fields = ['id', 'nom', 'district']
        read_only_fields = fields


class DepartementSerializer(serializers.ModelSerializer):
    # `region` vaut null pour les districts autonomes (Abidjan, Yamoussoukro)
    class Meta:
        model = Departement
        fields = ['id', 'nom', 'region', 'district']
        read_only_fields = fields


class SousPrefectureSerializer(serializers.ModelSerializer):
    class Meta:
        model = SousPrefecture
        fields = ['id', 'nom', 'type', 'departement']
        read_only_fields = fields


class PaysField(serializers.SlugRelatedField):
    """
    Pays par son code ISO 3166-1 alpha-2 (« CI », « FR »), en entrée comme en
    sortie. Les minuscules sont acceptées ; une valeur vide vaut « non précisé ».
    """
    default_error_messages = {
        'does_not_exist': "Pays inconnu : « {value} ». Indiquez un code ISO à deux lettres (ex. CI, FR).",
        'invalid': "Indiquez le pays par son code ISO à deux lettres (ex. CI, FR).",
    }

    def __init__(self, **kwargs):
        kwargs.setdefault('queryset', Pays.objects.all())
        kwargs.setdefault('required', False)
        kwargs.setdefault('allow_null', True)
        super().__init__(slug_field='code', **kwargs)

    def validate_empty_values(self, data):
        if data == '':
            data = None
        return super().validate_empty_values(data)

    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail('invalid')
        return super().to_internal_value(data.strip().upper())
