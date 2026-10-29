from django import forms
from django.contrib import admin, messages
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError

from base.fichiers import PhotosPriveesAdmin, vignettes_admin
from commissariat import connexion
from commissariat.models import Agent, Alerte, Commissariat, Depot, Inventaire, JournalGuichet


@admin.register(Commissariat)
class CommissariatAdmin(admin.ModelAdmin):
    list_display = ['code', 'nom', 'ville', 'commune', 'quartier', 'telephone', 'latitude', 'longitude',
                    'ouvert', 'ouvert_weekend', 'active']
    list_filter = ['ville', 'commune', 'ouvert', 'ouvert_weekend', 'active']
    search_fields = ['code', 'nom', 'quartier', 'adresse']
    actions = ['preparer_reversement']

    @admin.action(description="Préparer le reversement de la part de la police")
    def preparer_reversement(self, request, queryset):
        from transaction import reversement
        for poste in queryset:
            try:
                ligne = reversement.preparer(poste, request.user)
                self.message_user(request, f"{poste} : {ligne.montant} FCFA à verser ({ligne.nombre_dossiers} pièces).")
            except reversement.ErreurReversement as exc:
                self.message_user(request, f"{poste} : {exc}", messages.WARNING)


class AgentForm(forms.ModelForm):
    nouveau_mot_de_passe = forms.CharField(
        label="Mot de passe provisoire",
        required=False,
        strip=False,
        widget=forms.PasswordInput(render_value=False),
        help_text="Obligatoire à la création. À la modification, laisser vide pour garder le mot de passe actuel. "
                  "L'agent devra le changer à sa première connexion.",
    )

    class Meta:
        model = Agent
        fields = '__all__'

    def clean(self):
        donnees = super().clean()
        mot_de_passe = donnees.get('nouveau_mot_de_passe')
        if not self.instance.pk and not mot_de_passe:
            self.add_error('nouveau_mot_de_passe', "Donnez un mot de passe provisoire à l'agent.")
        elif mot_de_passe:
            try:
                validate_password(mot_de_passe, user=donnees.get('compte'))
            except ValidationError as exc:
                self.add_error('nouveau_mot_de_passe', exc)
        return donnees


@admin.register(Agent)
class AgentAdmin(admin.ModelAdmin):
    """
    Création d'un agent : créer d'abord son compte (téléphone) dans « Comptes »,
    puis le profil ici avec un mot de passe provisoire. L'agent se connecte au
    guichet avec son matricule et ce mot de passe, qu'il doit changer aussitôt.
    """
    form = AgentForm
    list_display = ['matricule', 'nom', 'grade', 'commissariat', 'compte', 'mot_de_passe_provisoire',
                    'bloque_jusqu_au', 'active']
    list_filter = ['grade', 'commissariat', 'mot_de_passe_provisoire', 'active']
    search_fields = ['matricule', 'nom', 'compte__telephone']
    raw_id_fields = ['compte']
    readonly_fields = ['mot_de_passe_provisoire', 'echecs_connexion', 'bloque_jusqu_au']
    actions = ['debloquer_connexion']

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        mot_de_passe = form.cleaned_data.get('nouveau_mot_de_passe')
        if mot_de_passe:
            connexion.definir_mot_de_passe_provisoire(obj, mot_de_passe)
            self.message_user(request, f"{obj} : mot de passe provisoire enregistré, à changer à la première connexion.")

    @admin.action(description="Débloquer la connexion (après trop d'essais faux)")
    def debloquer_connexion(self, request, queryset):
        nombre = queryset.update(echecs_connexion=0, bloque_jusqu_au=None)
        self.message_user(request, f"{nombre} agent(s) débloqué(s).")


@admin.register(Depot)
class DepotAdmin(PhotosPriveesAdmin, admin.ModelAdmin):
    """Registre en consultation : les dépôts et restitutions passent par le guichet."""
    list_display = ['dossier', 'commissariat', 'statut', 'etat_piece', 'agent_depot', 'date_depot', 'date_restitution']
    list_filter = ['statut', 'commissariat', 'etat_piece']
    search_fields = ['dossier__code_depot', 'dossier__code_retrait']
    readonly_fields = [
        'dossier', 'commissariat', 'statut', 'agent_depot', 'date_depot', 'etat_piece', 'numero_piece_deposant',
        'agent_restitution', 'numero_piece_proprietaire', 'jeton_decharge', 'jeton_expire_le',
        'decharge_signee_le', 'date_restitution', 'created_at', 'updated_at', 'photo_du_depot',
    ]

    @admin.display(description="Photo prise au dépôt")
    def photo_du_depot(self, depot):
        return vignettes_admin(depot.photo_depot)

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Alerte)
class AlerteAdmin(admin.ModelAdmin):
    list_display = ['code', 'type_document', 'nom_proprietaire', 'gravite', 'statut', 'agent', 'created_at']
    list_filter = ['gravite', 'statut']
    search_fields = ['nom_proprietaire', 'type_document']


@admin.register(JournalGuichet)
class JournalGuichetAdmin(admin.ModelAdmin):
    """Journal d'audit : consultation seulement (vérifier l'intégrité : manage.py verifier_journal)."""
    list_display = ['created_at', 'action', 'commissariat_id', 'agent_id', 'dossier_id', 'depot_id']
    list_filter = ['action']
    search_fields = ['dossier_id', 'depot_id']
    readonly_fields = [f.name for f in JournalGuichet._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Inventaire)
class InventaireAdmin(admin.ModelAdmin):
    list_display = ['commissariat', 'created_at', 'agent', 'pieces_attendues', 'conforme']
    list_filter = ['commissariat']
    readonly_fields = ['commissariat', 'agent', 'pieces_attendues', 'manquants', 'commentaire', 'created_at']

    @admin.display(boolean=True, description="Conforme")
    def conforme(self, inventaire):
        return inventaire.conforme

    def has_add_permission(self, request):
        return False

