from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from base.models.utils.standard_model import StandardModel


class TypeDocument(StandardModel):

    class Meta:
        verbose_name = "Type de document"
        verbose_name_plural = "Types de documents"
        ordering = ['nom']

    NOM_CHOICES = [
        ('CNI', "Carte Nationale d'Identité"),
        ('PASSEPORT', 'Passeport'),
        ('PERMIS', 'Permis de conduire'),
        ('CARTE_BANCAIRE', 'Carte bancaire'),
    ]

    nom = models.CharField(
        max_length=20,
        choices=NOM_CHOICES,
        unique=True,
        verbose_name="Nom du type de document"
    )
    # Identifiant utilisé par le frontend (cni, passport, license, bank-card)
    slug = models.SlugField(
        max_length=30,
        unique=True,
        verbose_name="Identifiant frontend"
    )
    description = models.TextField(blank=True, verbose_name="Description du type de document")

    # Grille tarifaire
    montant_recompense = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        verbose_name="Montant total de la récompense"
    )
    commission_klata = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        verbose_name="Commission KLATA"
    )

    @property
    def montant_inventeur(self):
        """Montant que l'inventeur recevra."""
        return self.montant_recompense - self.commission_klata

    def clean(self):
        if self.commission_klata > self.montant_recompense:
            raise ValidationError("La commission ne peut pas dépasser le montant de la récompense.")

    def __str__(self):
        return self.get_nom_display()
