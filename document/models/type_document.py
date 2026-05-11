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
        unique=True
    )
    description = models.TextField(blank=True)

    def __str__(self):
        return self.get_nom_display()