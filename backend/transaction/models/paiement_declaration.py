from django.conf import settings
from django.db import models

from base.models.utils.standard_model import StandardModel
from document.models.trouver import DeclarationDecouverte


class PaiementDeclaration(StandardModel):
    """
    Frais d'annonce (100 FCFA par défaut) payés par l'inventeur :
    un paiement couvre un groupe de déclarations.
    """

    class Meta:
        verbose_name = "Paiement de déclaration"
        verbose_name_plural = "Paiements de déclaration"
        ordering = ['-created_at']

    STATUT_CHOICES = [
        ('en_attente', 'En attente'),
        ('paye',       'Payé'),
        ('echoue',     'Échoué'),
        ('rembourse',  'Remboursé'),
    ]

    inventeur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        verbose_name='Inventeur',
        related_name='paiements_declaration'
    )

    # Un paiement couvre plusieurs déclarations
    declarations = models.ManyToManyField(
        DeclarationDecouverte,
        related_name='paiement',
        verbose_name="Déclarations couvertes",
    )

    montant = models.DecimalField(
        max_digits=10,
        decimal_places=2,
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
        verbose_name="Date du paiement"
    )

    def __str__(self):
        return f"Paiement {self.montant} FCFA — {self.inventeur} — {self.statut}"
