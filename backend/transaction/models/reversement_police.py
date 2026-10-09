from django.conf import settings
from django.db import models

from base.models.utils.standard_model import StandardModel


class ReversementPolice(StandardModel):
    """
    Reversement à un commissariat des parts de la police des pièces qu'il a
    rendues. Comme pour les retraits, le transfert se fait à la main : l'équipe
    prépare le reversement (il regroupe les parts dues au poste), effectue le
    virement, puis le marque versé avec la référence du transfert.
    """

    class Meta:
        verbose_name = "Reversement à la police"
        verbose_name_plural = "Reversements à la police"
        ordering = ['-created_at']

    STATUT_CHOICES = [
        ('a_verser', 'À verser'),
        ('verse', 'Versé'),
        ('annule', 'Annulé (parts remises en attente)'),
    ]

    commissariat = models.ForeignKey(
        'commissariat.Commissariat', on_delete=models.PROTECT, related_name='reversements', verbose_name="Poste"
    )
    montant = models.DecimalField(max_digits=12, decimal_places=2, verbose_name="Montant (FCFA)")
    nombre_dossiers = models.PositiveIntegerField(verbose_name="Nombre de pièces rendues")
    statut = models.CharField(max_length=10, choices=STATUT_CHOICES, default='a_verser', verbose_name="Statut")
    reference = models.CharField(max_length=100, blank=True, verbose_name="Référence du transfert")
    prepare_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='reversements_prepares',
        verbose_name="Préparé par",
    )
    traite_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
        related_name='reversements_traites', verbose_name="Traité par",
    )
    traite_le = models.DateTimeField(null=True, blank=True, verbose_name="Traité le")

    def __str__(self):
        return f"Reversement {self.montant} FCFA — {self.commissariat} — {self.get_statut_display()}"
