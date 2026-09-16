from django.db import models
from django.conf import settings
from backend.base.models.utils.standard_model import StandardModel


class Transaction(StandardModel):

    class Meta:
        verbose_name = "Transaction"
        verbose_name_plural = "Transactions"

    STATUT_CHOICES = [
        ('en_attente',   'En attente de paiement'),
        ('en_sequestre', 'En séquestre '),
        ('libere',       'Libéré à l\'inventeur '),
        ('rembourse',    'Remboursé au perdant'),
        ('echoue',       'Échoué '),
    ]

    perdant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        verbose_name='Perdant',
        related_name='transactions_perte'
    )
    inventeur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        verbose_name='Inventeur',
        related_name='transactions_decouverte'
    )
    declaration_perte = models.ForeignKey(
        'document.DeclarationPerte',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name='Déclaration de perte',
        related_name='transactions'
    )
    declaration_decouverte = models.ForeignKey(
        'document.DeclarationDecouverte',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name='Déclaration de découverte',
        related_name='transactions'
    )

    # Montants fixés par TypeDocument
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

    statut = models.CharField(
        max_length=20,
        choices=STATUT_CHOICES,
        default='en_attente',
        verbose_name="Statut de la transaction"
    )
    reference_genius = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        verbose_name="Référence Genius Pay"
    )
    lien_paiement = models.URLField(
        blank=True,
        null=True,
        verbose_name="Lien de paiement"
    )
    date_liberation = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Date de libération"
    )

    def clean(self):
        if self.pk:
            try:
                old = Transaction.objects.get(pk=self.pk)
                
                # 1. State Machine Validation
                valid_transitions = {
                    'en_attente': ['en_attente', 'en_sequestre', 'echoue'],
                    'en_sequestre': ['en_sequestre', 'libere', 'rembourse'],
                    'libere': ['libere'],
                    'rembourse': ['rembourse'],
                    'echoue': ['echoue'],
                }
                if old.statut != self.statut:
                    if self.statut not in valid_transitions.get(old.statut, []):
                        from django.core.exceptions import ValidationError
                        raise ValidationError(f"Transition invalide de {old.statut} vers {self.statut}.")
                
                # 2. Immutable amounts once payment is in progress or done
                if old.statut in ['en_sequestre', 'libere', 'rembourse']:
                    if (old.montant_recompense != self.montant_recompense or 
                        old.commission_klata != self.commission_klata or 
                        old.montant_inventeur != self.montant_inventeur):
                        from django.core.exceptions import ValidationError
                        raise ValidationError("Les montants ne peuvent plus être modifiés une fois le paiement initié.")
            except Transaction.DoesNotExist:
                pass

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Transaction {self.montant_recompense} FCFA — {self.statut}"