from rest_framework import serializers

from localisation.models import Commune, Ville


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
            'population', 'service_disponible',
        ]
        read_only_fields = fields


class VilleDetailSerializer(VilleSerializer):
    communes = CommuneSerializer(many=True, read_only=True)

    class Meta(VilleSerializer.Meta):
        fields = VilleSerializer.Meta.fields + ['communes']
        read_only_fields = fields
