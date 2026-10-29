from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from base.models.utils.standard_model import StandardModel


class Transaction(StandardModel):
    """
    Dossier de restitution entre la personne qui a perdu une pièce et celle
    qui l'a trouvée : demande d'accès, puis paiement de la récompense en
    séquestre, remise et libération.
    """

    class Meta:
        verbose_name = "Transaction"
        verbose_name_plural = "Transactions"
        ordering = ['-created_at']

    STATUT_CHOICES = [
        ('en_attente',   'En attente de paiement'),
        ('en_sequestre', 'En séquestre'),
        ('libere',       "Libéré à l'inventeur"),
        ('rembourse',    'Remboursé au perdant'),
        ('echoue',       'Paiement échoué'),
    ]

    # Transitions autorisées : un paiement échoué peut être retenté.
    TRANSITIONS = {
        'en_attente': {'en_sequestre', 'echoue'},
        'echoue': {'en_attente', 'en_sequestre'},
        'en_sequestre': {'libere', 'rembourse'},
        'libere': set(),
        'rembourse': set(),
    }
    STATUTS_PAIEMENT_ENGAGE = {'en_sequestre', 'libere', 'rembourse'}

    # Étape 1 du dossier : la personne qui a trouvé la pièce compare les
    # informations du demandeur et lui ouvre (ou non) l'accès à la photo.
    ACCES_CHOICES = [
        ('demande', "Demande d'accès en attente"),
        ('accorde', 'Accès accordé'),
        ('refuse',  'Accès refusé'),
    ]

    perdant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        verbose_name='Perdant',
        related_name='transactions_perte'
    )
    inventeur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        verbose_name='Inventeur',
        related_name='transactions_decouverte'
    )
    declaration_perte = models.ForeignKey(
        'document.DeclarationPerte',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        verbose_name='Déclaration de perte',
        related_name='transactions'
    )
    declaration_decouverte = models.ForeignKey(
        'document.DeclarationDecouverte',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        verbose_name='Déclaration de découverte',
        related_name='transactions'
    )

    # Montants fixés par TypeDocument au moment du rapprochement
    montant_recompense = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Montant total payé par le perdant"
    )
    commission_klata = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Commission KLATA"
    )
    montant_inventeur = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Montant reçu par l'inventeur"
    )
    # Récompense = part de l'inventeur + commission KLATA + part de la police
    part_police = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        verbose_name="Part de la police (commissariat de dépôt)"
    )
    # Renseigné quand la part de la police est prise dans un reversement au commissariat
    reversement_police = models.ForeignKey(
        'transaction.ReversementPolice',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='dossiers',
        verbose_name="Reversement à la police"
    )
    lot = models.ForeignKey(
        'transaction.Lot',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='dossiers',
        verbose_name="Pack multi-documents"
    )
    score_correspondance = models.PositiveSmallIntegerField(
        default=0,
        verbose_name="Score de correspondance (%)"
    )

    statut_acces = models.CharField(
        max_length=10,
        choices=ACCES_CHOICES,
        default='demande',
        verbose_name="Accès à la pièce"
    )
    date_reponse_acces = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date de réponse à la demande d'accès"
    )
    # Après l'accord, le propriétaire a un délai pour payer ; sinon la pièce
    # est remise à disposition (commande verifier_delais_depot).
    date_limite_paiement = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date limite de paiement"
    )
    statut = models.CharField(
        max_length=20,
        choices=STATUT_CHOICES,
        default='en_attente',
        verbose_name="Statut du paiement"
    )
    reference_genius = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        unique=True,
        verbose_name="Référence Genius Pay"
    )
    lien_paiement = models.URLField(
        max_length=500,
        blank=True,
        null=True,
        verbose_name="Lien de paiement"
    )
    date_paiement = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date du paiement en séquestre"
    )

    # Remise au commissariat : la personne qui a trouvé la pièce la dépose avec
    # son code DEP ; le propriétaire la retire avec son code RET. Les deux codes
    # sont créés au paiement ; le code RET n'est montré qu'après le dépôt.
    code_depot = models.CharField(
        max_length=10,
        unique=True,
        null=True,
        blank=True,
        verbose_name="Code de dépôt (DEP-XXXXXX)"
    )
    code_retrait = models.CharField(
        max_length=10,
        unique=True,
        null=True,
        blank=True,
        verbose_name="Code de retrait (RET-XXXXXX)"
    )
    date_limite_depot = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date limite de dépôt"
    )
    rappel_depot_envoye = models.BooleanField(default=False, verbose_name="Rappel de dépôt envoyé")
    relance_acces_envoyee = models.BooleanField(default=False, verbose_name="Relance de la demande d'accès envoyée")
    pourboire = models.DecimalField(
        max_digits=10, decimal_places=2, default=0,
        verbose_name="Pourboire (inclus dans la récompense, versé en entier à l'inventeur)",
    )
    rdv_commissariat = models.ForeignKey(
        'commissariat.Commissariat',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='rendez_vous',
        verbose_name="Poste du rendez-vous de dépôt"
    )
    rdv_date = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Rendez-vous de dépôt"
    )

    date_liberation = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date de libération"
    )

    def clean(self):
        if self.commission_klata is not None and self.montant_recompense is not None:
            if self.commission_klata + (self.part_police or 0) > self.montant_recompense:
                raise ValidationError("La commission et la part de la police ne peuvent pas dépasser la récompense.")
        if not self.pk:
            return
        old = Transaction.objects.filter(pk=self.pk).only(
            'statut', 'montant_recompense', 'commission_klata', 'montant_inventeur', 'part_police'
        ).first()
        if old is None:
            return

        # 1. Machine à états
        if old.statut != self.statut and self.statut not in self.TRANSITIONS.get(old.statut, set()):
            raise ValidationError(f"Transition invalide de {old.statut} vers {self.statut}.")

        # 2. Montants figés une fois le paiement engagé
        if old.statut in self.STATUTS_PAIEMENT_ENGAGE:
            if (old.montant_recompense != self.montant_recompense or
                    old.commission_klata != self.commission_klata or
                    old.part_police != self.part_police or
                    old.montant_inventeur != self.montant_inventeur):
                raise ValidationError("Les montants ne peuvent plus être modifiés une fois le paiement initié.")

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)

    @property
    def depot_actuel(self):
        """Ligne du registre du commissariat, ou None si la pièce n'est pas déposée."""
        try:
            return self.depot
        except models.ObjectDoesNotExist:
            return None

    @property
    def etape(self):
        """Étape affichée par le frontend : 1 vérification, 2 paiement, 3 au commissariat, 4 rendue."""
        if self.statut == 'libere':
            return 4
        if self.depot_actuel is not None:
            return 3
        if self.statut == 'en_sequestre':
            return 2
        return 1

    def __str__(self):
        return f"Transaction {self.montant_recompense} FCFA — {self.statut}"
