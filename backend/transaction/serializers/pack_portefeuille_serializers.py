from rest_framework import serializers

from base.utils import normaliser_telephone, valider_telephone_ci
from transaction.models import Lot, Retrait


class LotSerializer(serializers.ModelSerializer):
    dossiers = serializers.PrimaryKeyRelatedField(many=True, read_only=True)
    # Police + part nette de KLATA, calculée (rien de plus n'est stocké). Même format
    # que les autres montants du pack : chaîne décimale (« 5000.00 »), alors que la
    # grille publique (TarifPackSerializer) donne des entiers.
    part_klata_brute = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = Lot
        fields = [
            'id', 'dossiers', 'montant_recompense', 'commission_klata', 'part_police', 'part_klata_brute',
            'montant_inventeur', 'statut', 'lien_paiement', 'date_paiement', 'created_at',
        ]
        read_only_fields = fields


class TarifPackSerializer(serializers.Serializer):
    """
    Pack au plafond (FCFA) : montant_recompense est le prix maximum d'un pack,
    = montant_inventeur + part_police + commission_klata.
    """
    nombre_minimum = serializers.IntegerField()
    montant_recompense = serializers.IntegerField()
    montant_inventeur = serializers.IntegerField()
    part_police = serializers.IntegerField()
    commission_klata = serializers.IntegerField()
    part_klata_brute = serializers.IntegerField()


class CreationLotSerializer(serializers.Serializer):
    dossiers = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)


class RetraitSerializer(serializers.ModelSerializer):
    operateur_libelle = serializers.CharField(source='get_operateur_display', read_only=True)
    # Normalisé (espaces retirés) avant la validation du format
    telephone = serializers.CharField(max_length=25)
    # Code reçu par SMS sur le téléphone du compte (POST retraits/code/) : exigé
    # seulement quand l'argent part vers un autre numéro que celui du compte.
    code = serializers.CharField(max_length=10, required=False, allow_blank=True, write_only=True)

    class Meta:
        model = Retrait
        fields = [
            'id', 'montant', 'operateur', 'operateur_libelle', 'telephone', 'statut',
            'reference_operateur', 'motif_rejet', 'traite_le', 'created_at', 'code',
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
