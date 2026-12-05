from rest_framework import serializers
from document.models.type_document import TypeDocument


class TypeDocumentSerializer(serializers.ModelSerializer):
    """
    Type de document et sa grille : montant_recompense (prix payé par le
    propriétaire) = montant_inventeur + part_police + commission_klata (part
    nette de KLATA) ; part_klata_brute = part_police + commission_klata.
    prix_pack : prix de la pièce dans un pack (0 : tarif unitaire).
    """
    libelle = serializers.CharField(source='get_nom_display', read_only=True)
    montant_inventeur = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    part_klata_brute = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = TypeDocument
        fields = [
            'id',
            'nom',
            'libelle',
            'slug',
            'description',
            'montant_recompense',
            'commission_klata',
            'part_police',
            'montant_inventeur',
            'part_klata_brute',
            'prix_pack',
            'active',
        ]
        read_only_fields = fields


def exiger_numero(data, instance=None):
    """
    Refuse une déclaration sans numéro pour les types qui l'exigent (carte grise :
    immatriculation). Tient compte de la déclaration existante en modification partielle.
    """
    type_doc = data.get('type_document') or getattr(instance, 'type_document', None)
    numero = data['numero_document'] if 'numero_document' in data else getattr(instance, 'numero_document', '')
    message = type_doc.message_numero_obligatoire if type_doc is not None else None
    if message and not (numero or '').strip():
        raise serializers.ValidationError({'numero_document': message})


class TypeDocumentField(serializers.PrimaryKeyRelatedField):
    """
    Accepte l'id numérique, le slug frontend ('cni', 'bank-card', 'carte-grise')
    ou le code ('CNI', 'CARTE_BANCAIRE', 'CARTE_GRISE') d'un type de document actif.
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
