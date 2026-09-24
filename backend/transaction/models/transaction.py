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
        blank=True,
        null=True,
        verbose_name="Lien de paiement"
    )
    date_paiement = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date du paiement en séquestre"
    )

    # Remise du document : le perdant communique ce code à l'inventeur
    # au moment de l'échange ; l'inventeur le saisit pour prouver la remise.
    code_restitution = models.CharField(
        max_length=6,
        blank=True,
        verbose_name="Code de restitution"
    )
    tentatives_code = models.PositiveSmallIntegerField(
        default=0,
        verbose_name="Tentatives de code échouées"
    )
    confirme_par_inventeur = models.BooleanField(default=False, verbose_name="Remise confirmée par l'inventeur")
    confirme_par_perdant = models.BooleanField(default=False, verbose_name="Réception confirmée par le perdant")

    date_liberation = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date de libération"
    )

    def clean(self):
        if self.commission_klata is not None and self.montant_recompense is not None:
            if self.commission_klata > self.montant_recompense:
                raise ValidationError("La commission ne peut pas dépasser la récompense.")
        if not self.pk:
            return
        old = Transaction.objects.filter(pk=self.pk).only(
            'statut', 'montant_recompense', 'commission_klata', 'montant_inventeur'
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
                    old.montant_inventeur != self.montant_inventeur):
                raise ValidationError("Les montants ne peuvent plus être modifiés une fois le paiement initié.")

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)

    @property
    def remise_confirmee(self):
        return self.confirme_par_inventeur and self.confirme_par_perdant

    def __str__(self):
        return f"Transaction {self.montant_recompense} FCFA — {self.statut}"
