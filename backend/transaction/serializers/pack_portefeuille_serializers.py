from rest_framework import serializers

from base.utils import normaliser_telephone, valider_telephone_ci
from transaction.models import Lot, Retrait


class LotSerializer(serializers.ModelSerializer):
    dossiers = serializers.PrimaryKeyRelatedField(many=True, read_only=True)

    class Meta:
        model = Lot
        fields = [
            'id', 'dossiers', 'montant_recompense', 'commission_klata', 'part_police', 'montant_inventeur',
            'statut', 'lien_paiement', 'date_paiement', 'created_at',
        ]
        read_only_fields = fields


class CreationLotSerializer(serializers.Serializer):
    dossiers = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)


class RetraitSerializer(serializers.ModelSerializer):
    operateur_libelle = serializers.CharField(source='get_operateur_display', read_only=True)
    # Normalisé (espaces retirés) avant la validation du format
    telephone = serializers.CharField(max_length=25)

    class Meta:
        model = Retrait
        fields = [
            'id', 'montant', 'operateur', 'operateur_libelle', 'telephone', 'statut',
            'reference_operateur', 'motif_rejet', 'traite_le', 'created_at',
        ]
        read_only_fields = ['id', 'statut', 'reference_operateur', 'motif_rejet', 'traite_le', 'created_at']

    def validate_telephone(self, valeur):
        valeur = normaliser_telephone(valeur)
        valider_telephone_ci(valeur)
        return valeur


class PortefeuilleSerializer(serializers.Serializer):
    disponible = serializers.DecimalField(max_digits=12, decimal_places=2)
    a_venir = serializers.DecimalField(max_digits=12, decimal_places=2)
    total_gagne = serializers.DecimalField(max_digits=12, decimal_places=2)
    total_retire = serializers.DecimalField(max_digits=12, decimal_places=2)
    retraits_en_cours = serializers.DecimalField(max_digits=12, decimal_places=2)
    retrait_minimum = serializers.DecimalField(max_digits=12, decimal_places=2)
