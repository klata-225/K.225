from django.db import models

from base.models.utils.standard_model import StandardModel


class Commissariat(StandardModel):
    """Poste de police où les pièces sont déposées puis retirées."""

    class Meta:
        verbose_name = "Commissariat"
        verbose_name_plural = "Commissariats"
        ordering = ['ville', 'numero_arrondissement', 'nom']

    code = models.CharField(max_length=20, unique=True, verbose_name="Code (ex. ABJ-01)")
    nom = models.CharField(max_length=150, verbose_name="Nom")
    numero_arrondissement = models.PositiveSmallIntegerField(
        null=True, blank=True, verbose_name="N° d'arrondissement"
    )
    ville = models.ForeignKey(
        'localisation.Ville', on_delete=models.PROTECT, related_name='commissariats', verbose_name="Ville"
    )
    commune = models.ForeignKey(
        'localisation.Commune', on_delete=models.PROTECT, null=True, blank=True,
        related_name='commissariats', verbose_name="Commune",
    )
    quartier = models.CharField(max_length=150, blank=True, verbose_name="Quartier")
    adresse = models.CharField(max_length=255, blank=True, verbose_name="Adresse ou repère")
    telephone = models.CharField(max_length=60, blank=True, verbose_name="Téléphone")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True, verbose_name="Latitude")
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True, verbose_name="Longitude")
    source_position = models.CharField(
        max_length=120, blank=True, verbose_name="Source de la position (ex. OSM node/123)"
    )
    # Faux si la position vient d'une seule source ou reste à confirmer sur place
    position_verifiee = models.BooleanField(default=False, verbose_name="Position vérifiée")
    # Horaires des démarches (dépôt, retrait) : le poste reste ouvert 24h/24 pour les urgences (100)
    horaires_semaine = models.CharField(
        max_length=100, blank=True, default="08h00 – 17h00", verbose_name="Horaires en semaine"
    )
    horaires_weekend = models.CharField(max_length=100, blank=True, verbose_name="Horaires le week-end")
    # Un poste qui n'accepte pas de dépôt n'est pas proposé pour les rendez-vous
    ouvert = models.BooleanField(default=True, verbose_name="Accepte les dépôts")
    ouvert_weekend = models.BooleanField(default=False, verbose_name="Ouvert le week-end")

    @property
    def libelle(self):
        """Nom affiché : « Commissariat du 1er arrondissement - Plateau »."""
        lieu = self.commune.nom if self.commune_id else self.quartier
        return f"{self.nom} - {lieu}" if lieu else self.nom

    def __str__(self):
        return self.libelle
