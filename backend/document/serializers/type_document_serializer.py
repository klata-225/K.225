from rest_framework import serializers
from document.models.type_document import TypeDocument


class TypeDocumentSerializer(serializers.ModelSerializer):
    montant_inventeur = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = TypeDocument
        fields = [
            'id',
            'nom',
            'slug',
            'description',
            'montant_recompense',
            'commission_klata',
            'part_police',
            'montant_inventeur',
            'active',
        ]
        read_only_fields = fields


class TypeDocumentField(serializers.PrimaryKeyRelatedField):
    """
    Accepte l'id numérique, le slug frontend ('cni', 'bank-card')
    ou le code ('CNI', 'CARTE_BANCAIRE') d'un type de document actif.
    """

    def get_queryset(self):
        return TypeDocument.objects.filter(active=True)

    def to_internal_value(self, data):
        if isinstance(data, str) and not data.isdigit():
            valeur = data.strip()
            type_doc = (
                self.get_queryset().filter(slug=valeur.lower()).first()
                or self.get_queryset().filter(nom=valeur.replace('-', '_').upper()).first()
            )
            if type_doc is None:
                self.fail('does_not_exist', pk_value=data)
            return type_doc
        return super().to_internal_value(data)
