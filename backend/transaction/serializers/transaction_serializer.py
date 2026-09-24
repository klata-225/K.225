from rest_framework import serializers

from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from transaction.models.transaction import Transaction


class ResumePerteSerializer(serializers.ModelSerializer):
    """Informations partagées avec l'autre partie : pas de pièce d'identité ni de date de naissance."""
    type_document = serializers.CharField(source='type_document.get_nom_display')

    class Meta:
        model = DeclarationPerte
        fields = ['id', 'type_document', 'nom_proprietaire', 'date_perte', 'lieu_perte', 'statut']
        read_only_fields = fields


class ResumeDecouverteSerializer(serializers.ModelSerializer):
    type_document = serializers.CharField(source='type_document.get_nom_display')

    class Meta:
        model = DeclarationDecouverte
        fields = ['id', 'type_document', 'nom_sur_document', 'date_decouverte', 'lieu_decouverte', 'statut']
        read_only_fields = fields


class TransactionSerializer(serializers.ModelSerializer):
    """
    Lecture seule : toutes les évolutions passent par les actions dédiées
    (initier_sequestre, confirmer_remise, ...) ou par le webhook de paiement.
    """
    declaration_perte_detail = ResumePerteSerializer(source='declaration_perte', read_only=True)
    declaration_decouverte_detail = ResumeDecouverteSerializer(source='declaration_decouverte', read_only=True)
    role = serializers.SerializerMethodField()
    code_restitution = serializers.SerializerMethodField()

    class Meta:
        model = Transaction
        fields = [
            'id',
            'role',
            'declaration_perte',
            'declaration_perte_detail',
            'declaration_decouverte',
            'declaration_decouverte_detail',
            'montant_recompense',
            'commission_klata',
            'montant_inventeur',
            'score_correspondance',
            'statut',
            'lien_paiement',
            'date_paiement',
            'code_restitution',
            'confirme_par_inventeur',
            'confirme_par_perdant',
            'date_liberation',
            'created_at',
        ]
        read_only_fields = fields

    def _utilisateur(self):
        request = self.context.get('request')
        return getattr(request, 'user', None)

    def get_role(self, obj):
        utilisateur = self._utilisateur()
        if utilisateur is None:
            return None
        if obj.perdant_id == utilisateur.pk:
            return 'perdant'
        if obj.inventeur_id == utilisateur.pk:
            return 'inventeur'
        return 'admin' if utilisateur.is_staff else None

    def get_code_restitution(self, obj):
        """Le code n'est visible que par le perdant, une fois la récompense en séquestre."""
        utilisateur = self._utilisateur()
        if utilisateur is not None and obj.perdant_id == utilisateur.pk and obj.statut == 'en_sequestre':
            return obj.code_restitution
        return None


class ConfirmationRemiseSerializer(serializers.Serializer):
    code_restitution = serializers.RegexField(r'^\d{6}$', error_messages={'invalid': "Le code doit contenir 6 chiffres."})
