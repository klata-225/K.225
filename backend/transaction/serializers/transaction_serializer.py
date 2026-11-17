from rest_framework import serializers

from base.fichiers import lien_prive
from commissariat.models import Commissariat
from document.apercu import apercu
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from document.serializers.perdu_serializer import valider_date_passee, valider_lieu, valider_nom_complet
from document.serializers.type_document_serializer import exiger_numero
from transaction.models.transaction import Transaction


def masquer_numero(numero):
    """Numéro de pièce avant paiement : seuls les 3 derniers caractères restent lisibles."""
    numero = numero or ''
    if len(numero) <= 3:
        # Numéro trop court : le montrer en entier reviendrait à ne rien masquer
        return '•' * len(numero)
    return '•' * (len(numero) - 3) + numero[-3:]


def _masquer_mot(mot):
    if len(mot) <= 3:
        return mot[:1] + '•' * (len(mot) - 1)
    debut = 2 if len(mot) >= 6 else 1
    return mot[:debut] + '•' * (len(mot) - debut - 1) + mot[-1]


def masquer_nom(nom):
    """
    Nom et prénoms avant paiement : le début et la fin de chaque mot restent
    lisibles (KOUASSI AMANI JEAN -> KO••••I A•••I J••N), assez pour que le
    propriétaire se reconnaisse, pas pour recopier le nom.
    """
    resultat, mot = [], ''
    for caractere in nom or '':
        if caractere.isalpha():
            mot += caractere
        else:
            resultat.append(_masquer_mot(mot) + caractere)
            mot = ''
    return ''.join(resultat) + _masquer_mot(mot)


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
            'pays_naissance', 'pays_delivrance',
            'date_perte', 'lieu_perte', 'description_perte', 'statut',
        ]
        read_only_fields = fields


class TransactionSerializer(serializers.ModelSerializer):
    """
    Dossier de restitution, en lecture seule : les changements passent par les
    actions dédiées (reclamer, accorder_acces, initier_sequestre...) ou par le
    webhook de paiement.
    """
    # Récompense payée : la pièce se dévoile entièrement au propriétaire
    STATUTS_PAYES = ('en_sequestre', 'libere')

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
            'part_police',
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
        photo et le numéro qu'une fois l'accès accordé, et seulement masqués
        (aperçu flouté, fin du numéro, lettres du nom) tant que la récompense n'est pas payée.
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

            def url(nom):
                # Lien signé de courte durée, signé seulement pour ce que cette personne peut voir
                return lien_prive(request, nom)

            masque = role == 'perdant' and obj.statut not in self.STATUTS_PAYES
            # Avant paiement : le lien de l'aperçu flouté, jamais celui de l'original
            photo = apercu if masque else (lambda image: image.name if image else None)
            detail.update({
                'nom_sur_document': (
                    masquer_nom(decouverte.nom_sur_document) if masque else decouverte.nom_sur_document
                ),
                'numero_document': (
                    masquer_numero(decouverte.numero_document) if masque else decouverte.numero_document
                ),
                'photo_document': url(photo(decouverte.photo_document)),
                'photo_document_verso': url(photo(decouverte.photo_document_verso)),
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

    def validate_nom_proprietaire(self, valeur):
        return valider_nom_complet(valeur)

    def validate_lieu_naissance(self, valeur):
        return valider_lieu(valeur)

    def validate_lieu_perte(self, valeur):
        return valider_lieu(valeur)

    def validate(self, data):
        if data.get('declaration_perte'):
            return data
        manquants = [c for c in ('nom_proprietaire', 'date_perte', 'lieu_perte') if not data.get(c)]
        if manquants:
            raise serializers.ValidationError({
                c: "Ce champ est obligatoire sans déclaration de perte." for c in manquants
            })
        exiger_numero({'type_document': data['decouverte'].type_document,
                       'numero_document': data.get('numero_document')})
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
