from rest_framework import serializers

from commissariat.models import Commissariat
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from document.serializers.perdu_serializer import valider_date_passee
from transaction.models.transaction import Transaction


class ResumePerteSerializer(serializers.ModelSerializer):
    """
    Ce que le demandeur a déclaré : sert à la personne qui a trouvé la pièce
    pour vérifier qu'elle lui appartient. Jamais de pièce d'identité.
    """
    type_document = serializers.CharField(source='type_document.get_nom_display')

    class Meta:
        model = DeclarationPerte
        fields = [
            'id', 'type_document', 'nom_proprietaire', 'date_naissance', 'lieu_naissance',
            'date_perte', 'lieu_perte', 'description_perte', 'statut',
        ]
        read_only_fields = fields


class TransactionSerializer(serializers.ModelSerializer):
    """
    Dossier de restitution, en lecture seule : les changements passent par les
    actions dédiées (reclamer, accorder_acces, initier_sequestre...) ou par le
    webhook de paiement.
    """
    declaration_perte_detail = ResumePerteSerializer(source='declaration_perte', read_only=True)
    declaration_decouverte_detail = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    etape = serializers.IntegerField(read_only=True)
    code_depot = serializers.SerializerMethodField()
    code_retrait = serializers.SerializerMethodField()
    rendez_vous = serializers.SerializerMethodField()
    depot = serializers.SerializerMethodField()
    temoignage_laisse = serializers.SerializerMethodField()

    class Meta:
        model = Transaction
        fields = [
            'id',
            'role',
            'statut_acces',
            'date_reponse_acces',
            'declaration_perte',
            'declaration_perte_detail',
            'declaration_decouverte',
            'declaration_decouverte_detail',
            'montant_recompense',
            'commission_klata',
            'montant_inventeur',
            'pourboire',
            'score_correspondance',
            'statut',
            'lien_paiement',
            'date_paiement',
            'etape',
            'code_depot',
            'code_retrait',
            'date_limite_depot',
            'rendez_vous',
            'depot',
            'date_liberation',
            'lot',
            'temoignage_laisse',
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

    def get_declaration_decouverte_detail(self, obj):
        """
        La personne qui a trouvé la pièce voit tout. Le demandeur ne voit la
        photo et le numéro qu'une fois l'accès accordé.
        """
        decouverte = obj.declaration_decouverte
        if decouverte is None:
            return None
        detail = {
            'id': decouverte.pk,
            'type_document': decouverte.type_document.get_nom_display(),
            'date_decouverte': decouverte.date_decouverte,
            'lieu_decouverte': decouverte.lieu_decouverte,
            'description': decouverte.description,
            'statut': decouverte.statut,
        }
        role = self.get_role(obj)
        if role in ('inventeur', 'admin') or obj.statut_acces == 'accorde':
            request = self.context.get('request')

            def url(image):
                if not image:
                    return None
                return request.build_absolute_uri(image.url) if request else image.url

            detail.update({
                'nom_sur_document': decouverte.nom_sur_document,
                'numero_document': decouverte.numero_document,
                'photo_document': url(decouverte.photo_document),
                'photo_document_verso': url(decouverte.photo_document_verso),
            })
        return detail

    def get_code_depot(self, obj):
        """Code à présenter au guichet pour déposer : réservé à la personne qui a trouvé la pièce."""
        if self.get_role(obj) == 'inventeur' and obj.statut == 'en_sequestre' and obj.depot_actuel is None:
            return obj.code_depot
        return None

    def get_code_retrait(self, obj):
        """Code de retrait : montré au propriétaire seulement quand la pièce est au commissariat."""
        depot = obj.depot_actuel
        if self.get_role(obj) == 'perdant' and depot is not None and depot.statut == 'en_garde':
            return obj.code_retrait
        return None

    def get_rendez_vous(self, obj):
        if obj.rdv_commissariat_id is None:
            return None
        poste = obj.rdv_commissariat
        return {
            'commissariat_id': poste.pk,
            'commissariat': poste.libelle,
            'adresse': poste.adresse,
            'date': obj.rdv_date,
        }

    def get_temoignage_laisse(self, obj):
        utilisateur = self._utilisateur()
        if utilisateur is None or obj.statut != 'libere':
            return False
        return any(t.auteur_id == utilisateur.pk for t in obj.temoignages.all())

    def get_depot(self, obj):
        depot = obj.depot_actuel
        if depot is None:
            return None
        return {
            'statut': depot.statut,
            'commissariat': depot.commissariat.libelle,
            'adresse': depot.commissariat.adresse,
            'telephone': depot.commissariat.telephone,
            'horaires': depot.commissariat.horaires_semaine,
            'date_depot': depot.date_depot,
            'date_restitution': depot.date_restitution,
        }


class ReclamationSerializer(serializers.Serializer):
    """
    « C'est ma pièce » : la pièce trouvée, et soit une de mes déclarations de
    perte, soit les informations qui permettront de vérifier que la pièce est à moi.
    """
    decouverte = serializers.PrimaryKeyRelatedField(
        queryset=DeclarationDecouverte.objects.filter(active=True, statut='en_attente'),
        error_messages={'does_not_exist': "Cette pièce n'est plus disponible."},
    )
    declaration_perte = serializers.PrimaryKeyRelatedField(
        queryset=DeclarationPerte.objects.filter(active=True, statut='en_recherche'),
        required=False,
        allow_null=True,
    )
    nom_proprietaire = serializers.CharField(max_length=200, required=False, allow_blank=True)
    numero_document = serializers.CharField(max_length=100, required=False, allow_blank=True)
    date_naissance = serializers.DateField(required=False, allow_null=True, validators=[valider_date_passee])
    lieu_naissance = serializers.CharField(max_length=250, required=False, allow_blank=True)
    date_perte = serializers.DateField(required=False, allow_null=True, validators=[valider_date_passee])
    lieu_perte = serializers.CharField(max_length=255, required=False, allow_blank=True)
    description_perte = serializers.CharField(required=False, allow_blank=True)

    CHAMPS_PERTE = [
        'nom_proprietaire', 'numero_document', 'date_naissance', 'lieu_naissance',
        'date_perte', 'lieu_perte', 'description_perte',
    ]

    def validate(self, data):
        if data.get('declaration_perte'):
            return data
        manquants = [c for c in ('nom_proprietaire', 'date_perte', 'lieu_perte') if not data.get(c)]
        if manquants:
            raise serializers.ValidationError({
                c: "Ce champ est obligatoire sans déclaration de perte." for c in manquants
            })
        if len(data['nom_proprietaire'].split()) < 2:
            raise serializers.ValidationError(
                {'nom_proprietaire': "Indiquez le nom et au moins un prénom tels qu'écrits sur la pièce."}
            )
        return data

    def infos_perte(self):
        return {
            c: self.validated_data[c] for c in self.CHAMPS_PERTE
            if self.validated_data.get(c) not in (None, '')
        }


class PlanificationDepotSerializer(serializers.Serializer):
    """Rendez-vous de dépôt choisi par la personne qui a trouvé la pièce."""
    commissariat = serializers.PrimaryKeyRelatedField(queryset=Commissariat.objects.filter(active=True))
    date = serializers.DateField()
    heure = serializers.RegexField(r'^\d{2}:\d{2}$', error_messages={'invalid': "Heure au format HH:MM."})
