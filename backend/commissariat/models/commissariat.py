from django.db import models

from base.models.utils.standard_model import StandardModel


class Commissariat(StandardModel):
    """Poste de police partenaire où les pièces sont déposées puis retirées."""

    class Meta:
        verbose_name = "Commissariat"
        verbose_name_plural = "Commissariats"
        ordering = ['code']

    code = models.CharField(max_length=20, unique=True, verbose_name="Code (ex. POL-01)")
    nom = models.CharField(max_length=150, verbose_name="Nom")
    commune = models.CharField(max_length=150, verbose_name="Commune")
    adresse = models.CharField(max_length=255, verbose_name="Adresse")
    telephone = models.CharField(max_length=30, blank=True, verbose_name="Téléphone")
    horaires_semaine = models.CharField(max_length=100, blank=True, verbose_name="Horaires en semaine")
    horaires_weekend = models.CharField(max_length=100, blank=True, verbose_name="Horaires le week-end")
    # Un poste fermé n'est plus proposé pour les rendez-vous de dépôt
    ouvert = models.BooleanField(default=True, verbose_name="Accepte les dépôts")
    ouvert_weekend = models.BooleanField(default=False, verbose_name="Ouvert le week-end")

    @property
    def libelle(self):
        """Nom affiché par le frontend : « 1er Arrondissement - Plateau »."""
        return f"{self.nom} - {self.commune}"

    def __str__(self):
        return self.libelle
