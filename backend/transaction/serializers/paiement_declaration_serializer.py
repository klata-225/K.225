from rest_framework import serializers

from document.models.trouver import DeclarationDecouverte
from transaction.models.paiement_declaration import PaiementDeclaration


class DeclarationsInventeurField(serializers.PrimaryKeyRelatedField):
    """N'accepte que les déclarations actives de l'inventeur connecté, pas encore payées."""

    default_error_messages = {
        **serializers.PrimaryKeyRelatedField.default_error_messages,
        'does_not_exist': "Annonce introuvable, déjà payée, ou comprise dans un autre paiement en cours.",
    }

    def get_queryset(self):
        request = self.context.get('request')
        if request is None or not request.user.is_authenticated:
            return DeclarationDecouverte.objects.none()
        # Exclut les pièces déjà payées ou couvertes par un paiement en cours
        return DeclarationDecouverte.objects.filter(
            inventeur=request.user,
            active=True,
            frais_payes=False,
        ).exclude(paiement__statut__in=('en_attente', 'paye'))


class PaiementDeclarationSerializer(serializers.ModelSerializer):

    declarations = DeclarationsInventeurField(many=True)

    class Meta:
        model = PaiementDeclaration
        fields = [
            'id',
            'declarations',
            'montant',
            'statut',
            'lien_paiement',
            'date_paiement',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'montant',        # fixé par FRAIS_DECLARATION_FCFA
            'statut',         # géré par le webhook
            'lien_paiement',  # généré par Jèko
            'date_paiement',
            'created_at',
        ]

    def validate_declarations(self, declarations):
        if not declarations:
            raise serializers.ValidationError("Sélectionnez au moins une déclaration.")
        if len(set(d.pk for d in declarations)) != len(declarations):
            raise serializers.ValidationError("Une déclaration est présente en double.")
        return declarations
