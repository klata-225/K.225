from django.conf import settings
from django.db import models

from base.models.utils.standard_model import StandardModel
from base.utils import valider_telephone_ci


class Retrait(StandardModel):
    """
    Demande de retrait des récompenses vers Mobile Money. En attendant l'API de
    versement Genius Pay, l'administration effectue le transfert à la main puis
    marque la demande payée (ou la rejette : le montant revient au solde).
    """

    class Meta:
        verbose_name = "Retrait"
        verbose_name_plural = "Retraits"
        ordering = ['-created_at']

    OPERATEUR_CHOICES = [
        ('wave', 'Wave'),
        ('orange', 'Orange Money'),
        ('mtn', 'MTN MoMo'),
    ]
    STATUT_CHOICES = [
        ('demande', 'Demandé (à traiter)'),
        ('paye', 'Payé'),
        ('rejete', 'Rejeté'),
    ]

    inventeur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='retraits', verbose_name='Bénéficiaire'
    )
    montant = models.DecimalField(max_digits=10, decimal_places=2, verbose_name="Montant (FCFA)")
    operateur = models.CharField(max_length=10, choices=OPERATEUR_CHOICES, verbose_name="Opérateur")
    telephone = models.CharField(max_length=20, validators=[valider_telephone_ci], verbose_name="Numéro Mobile Money")
    statut = models.CharField(max_length=10, choices=STATUT_CHOICES, default='demande', verbose_name="Statut")
    reference_operateur = models.CharField(max_length=100, blank=True, verbose_name="Référence du transfert")
    motif_rejet = models.CharField(max_length=255, blank=True, verbose_name="Motif du rejet")
    traite_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
        related_name='retraits_traites', verbose_name="Traité par",
    )
    traite_le = models.DateTimeField(null=True, blank=True, verbose_name="Traité le")

    def __str__(self):
        return f"Retrait {self.montant} FCFA — {self.get_operateur_display()} — {self.get_statut_display()}"
