from django.db import models
from django.conf import settings
from backend.base.models.utils.standard_model import StandardModel
from backend.document.models.trouver import DeclarationDecouverte


class PaiementDeclaration(StandardModel):
    """
    100 FCFA payé par l'inventeur
    couvre TOUTES ses déclarations en une fois.
    """

    class Meta:
        verbose_name = "Paiement de déclaration"
        verbose_name_plural = "Paiements de déclaration"

    STATUT_CHOICES = [
        ('en_attente', 'En attente'),
        ('paye',       'Payé '),
        ('echoue',     'Échoué '),
        ('rembourse',  'Remboursé'),
    ]

    inventeur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        verbose_name='Inventeur',
        related_name='paiements_declaration'
    )

    # Un paiement couvre plusieurs déclarations
    declarations = models.ManyToManyField(
        DeclarationDecouverte,
        related_name='paiement',
        verbose_name="Déclarations couvertes",
        blank=True
    )

    montant = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=100.00,
        verbose_name="Montant payé (FCFA)"
    )
    statut = models.CharField(
        max_length=20,
        choices=STATUT_CHOICES,
        default='en_attente',
        verbose_name="Statut du paiement",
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

    def __str__(self):
        return f"Paiement {self.montant} FCFA — {self.inventeur} — {self.statut}"