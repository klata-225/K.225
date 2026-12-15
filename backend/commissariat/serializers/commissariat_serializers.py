from base.fichiers import FichiersPrivesMixin
from base.utils import valider_taille_image
from rest_framework import serializers

from commissariat.models import Agent, Alerte, Commissariat, Depot


class CommissariatSerializer(serializers.ModelSerializer):
    libelle = serializers.CharField(read_only=True)
    ville = serializers.CharField(source='ville.nom', read_only=True)
    commune = serializers.CharField(source='commune.nom', read_only=True, default=None)
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = Commissariat
        fields = [
            'id', 'code', 'nom', 'numero_arrondissement', 'libelle', 'ville', 'commune', 'quartier',
            'adresse', 'telephone', 'latitude', 'longitude', 'horaires_semaine', 'horaires_weekend',
            'ouvert', 'ouvert_weekend', 'distance_km',
        ]
        read_only_fields = fields

    def get_distance_km(self, obj):
        distance = getattr(obj, 'distance_km', None)
        return round(distance, 2) if distance is not None else None


class AgentSerializer(serializers.ModelSerializer):
    grade_libelle = serializers.CharField(source='get_grade_display', read_only=True)
    commissariat = CommissariatSerializer(read_only=True)
    telephone = serializers.CharField(source='compte.telephone', read_only=True)

    class Meta:
        model = Agent
        fields = ['id', 'matricule', 'nom', 'grade', 'grade_libelle', 'telephone', 'commissariat',
                  'mot_de_passe_provisoire']
        read_only_fields = fields


class ConnexionAgentSerializer(serializers.Serializer):
    matricule = serializers.CharField(max_length=30)
    mot_de_passe = serializers.CharField(max_length=128, trim_whitespace=False)


class ChangementMotDePasseSerializer(serializers.Serializer):
    actuel = serializers.CharField(max_length=128, trim_whitespace=False)
    nouveau = serializers.CharField(max_length=128, trim_whitespace=False)


def _nom_compte(compte):
    if compte is None:
        return ''
    return compte.get_full_name() or compte.telephone


class DepotSerializer(FichiersPrivesMixin, serializers.ModelSerializer):
    """Ligne du registre du poste. Photo du dépôt : lien signé de courte durée (base/fichiers.py)."""
    code_depot = serializers.CharField(source='dossier.code_depot', read_only=True)
    type_document = serializers.SerializerMethodField()
    numero_document = serializers.SerializerMethodField()
    nom_proprietaire = serializers.SerializerMethodField()
    # Ce qu'a déclaré la personne qui a trouvé la pièce
    nom_sur_document = serializers.SerializerMethodField()
    lieu_decouverte = serializers.SerializerMethodField()
    date_decouverte = serializers.SerializerMethodField()
    deposant_nom = serializers.SerializerMethodField()
    deposant_telephone = serializers.CharField(source='dossier.inventeur.telephone', read_only=True)
    etat_piece_libelle = serializers.CharField(source='get_etat_piece_display', read_only=True)
    commissariat = serializers.CharField(source='commissariat.libelle', read_only=True)
    agent_depot = serializers.CharField(source='agent_depot.nom', read_only=True)
    agent_restitution = serializers.CharField(source='agent_restitution.nom', read_only=True, default=None)

    class Meta:
        model = Depot
        fields = [
            'id', 'code_depot', 'type_document', 'numero_document', 'nom_proprietaire',
            'nom_sur_document', 'lieu_decouverte', 'date_decouverte',
            'deposant_nom', 'deposant_telephone', 'numero_piece_deposant',
            'etat_piece', 'etat_piece_libelle', 'photo_depot', 'statut', 'commissariat',
            'agent_depot', 'date_depot', 'agent_restitution', 'numero_piece_proprietaire',
            'decharge_signee_le', 'date_restitution',
        ]
        read_only_fields = fields

    def get_type_document(self, obj):
        decouverte = obj.dossier.declaration_decouverte
        return decouverte.type_document.get_nom_display() if decouverte else ''

    def get_numero_document(self, obj):
        decouverte = obj.dossier.declaration_decouverte
        return decouverte.numero_document if decouverte else ''

    def get_nom_proprietaire(self, obj):
        perte = obj.dossier.declaration_perte
        return perte.nom_proprietaire if perte else ''

    def get_nom_sur_document(self, obj):
        decouverte = obj.dossier.declaration_decouverte
        return decouverte.nom_sur_document if decouverte else ''

    def get_lieu_decouverte(self, obj):
        decouverte = obj.dossier.declaration_decouverte
        return decouverte.lieu_decouverte if decouverte else ''

    def get_date_decouverte(self, obj):
        decouverte = obj.dossier.declaration_decouverte
        return decouverte.date_decouverte.isoformat() if decouverte else None

    def get_deposant_nom(self, obj):
        return _nom_compte(obj.dossier.inventeur)


class DossierGuichetSerializer(serializers.Serializer):
    """
    Ce que l'agent voit en saisissant un code DEP ou RET : de quoi vérifier la
    pièce et l'identité de la personne au guichet. Le code de retrait n'est
    jamais affiché à l'agent.
    """

    def to_representation(self, dossier):
        """
        `pour_restitution` (contexte) : l'identité du propriétaire n'est montrée
        qu'à la restitution (code RET), jamais au dépôt (code DEP).
        """
        pour_restitution = self.context.get('pour_restitution', False)
        decouverte = dossier.declaration_decouverte
        perte = dossier.declaration_perte
        depot = dossier.depot_actuel
        return {
            'id': dossier.pk,
            'code_depot': dossier.code_depot,
            'etape': dossier.etape,
            'statut': dossier.statut,
            'document': {
                'type_document': decouverte.type_document.get_nom_display() if decouverte else '',
                'nom_sur_document': decouverte.nom_sur_document if decouverte else '',
                'numero_document': decouverte.numero_document if decouverte else '',
                'lieu_decouverte': decouverte.lieu_decouverte if decouverte else '',
                'description': decouverte.description if decouverte else '',
            },
            'proprietaire': {
                'nom': perte.nom_proprietaire if perte else '',
                'date_naissance': perte.date_naissance if perte else None,
                'lieu_naissance': perte.lieu_naissance if perte else '',
                'date_perte': perte.date_perte if perte else None,
                'lieu_perte': perte.lieu_perte if perte else '',
                'telephone': dossier.perdant.telephone if dossier.perdant else '',
            } if pour_restitution else None,
            'deposant': {
                'nom': _nom_compte(dossier.inventeur),
                'telephone': dossier.inventeur.telephone if dossier.inventeur else '',
            },
            'rendez_vous': {
                'commissariat': dossier.rdv_commissariat.libelle if dossier.rdv_commissariat else None,
                'date': dossier.rdv_date,
            },
            'date_limite_depot': dossier.date_limite_depot,
            'depot': DepotSerializer(depot, context=self.context).data if depot else None,
        }


class DepotCreationSerializer(serializers.Serializer):
    """Enregistrement d'un dépôt. Le poste est celui de l'agent connecté."""
    code_dossier = serializers.CharField(max_length=20)
    etat = serializers.ChoiceField(choices=Depot.ETAT_CHOICES)
    numero_piece_deposant = serializers.CharField(max_length=50)
    identite_verifiee = serializers.BooleanField()
    piece_conforme = serializers.BooleanField()
    # Photo de la pièce prise par l'agent : preuve de son état en cas de contestation
    photo = serializers.ImageField(required=False, allow_null=True, validators=[valider_taille_image])

    def validate_identite_verifiee(self, valeur):
        if not valeur:
            raise serializers.ValidationError("Vérifiez la pièce d'identité de la personne qui dépose.")
        return valeur

    def validate_piece_conforme(self, valeur):
        if not valeur:
            raise serializers.ValidationError("Vérifiez que la pièce correspond au dossier.")
        return valeur


class ReclamationGuichetSerializer(serializers.Serializer):
    """Le propriétaire se présente : l'agent saisit son code de retrait."""
    code_retrait = serializers.CharField(max_length=20, required=False)
    # Nom utilisé par l'ancienne maquette du frontend
    code_depot = serializers.CharField(max_length=20, required=False)

    def validate(self, data):
        code = data.get('code_retrait') or data.get('code_depot')
        if not code:
            raise serializers.ValidationError({'code_retrait': "Saisissez le code de retrait du propriétaire."})
        return {'code_retrait': code}


class NonConformiteSerializer(serializers.Serializer):
    """L'agent constate que la pièce gardée ne correspond pas au dossier."""
    remarque = serializers.CharField(max_length=200, required=False, allow_blank=True)


class ValidationRestitutionSerializer(serializers.Serializer):
    numero_piece_proprietaire = serializers.CharField(max_length=50)
    identite_verifiee = serializers.BooleanField()

    def validate_identite_verifiee(self, valeur):
        if not valeur:
            raise serializers.ValidationError("Comparez la pièce d'identité avec les informations du dossier.")
        return valeur


class SignatureDechargeSerializer(serializers.Serializer):
    jeton = serializers.CharField(max_length=64)


class AlerteSerializer(serializers.ModelSerializer):
    code = serializers.CharField(read_only=True)
    recompense = serializers.IntegerField(read_only=True)
    agent = serializers.CharField(source='agent.nom', read_only=True)
    date_perte = serializers.DateField(required=False)

    class Meta:
        model = Alerte
        fields = [
            'id', 'code', 'type_document', 'nom_proprietaire', 'date_perte', 'lieu_perte',
            'motif', 'gravite', 'statut', 'est_vol', 'recompense', 'agent', 'created_at',
        ]
        read_only_fields = ['id', 'code', 'recompense', 'agent', 'created_at']


class InventaireSerializer(serializers.Serializer):
    """Pièces réellement présentes au coffre (identifiants des dépôts du registre)."""
    presents = serializers.ListField(child=serializers.IntegerField(), allow_empty=True)
    commentaire = serializers.CharField(required=False, allow_blank=True, max_length=1000)

