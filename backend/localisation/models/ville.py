from django.db import models
from django.utils.text import slugify

from base.models.utils.standard_model import StandardModel


class Ville(StandardModel):
    """
    Ville de Côte d'Ivoire (données OpenStreetMap, licence ODbL).
    Toutes les villes sont connues ; `service_disponible` indique celles où
    KLATA fonctionne déjà (Abidjan seulement en V1).
    """

    class Meta:
        verbose_name = "Ville"
        verbose_name_plural = "Villes"
        ordering = ['nom']

    nom = models.CharField(max_length=120, unique=True, verbose_name="Nom")
    slug = models.SlugField(max_length=140, unique=True, verbose_name="Identifiant")
    district = models.CharField(max_length=120, blank=True, verbose_name="District")
    region = models.CharField(max_length=120, blank=True, verbose_name="Région")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, verbose_name="Latitude")
    longitude = models.DecimalField(max_digits=9, decimal_places=6, verbose_name="Longitude")
    population = models.PositiveIntegerField(null=True, blank=True, verbose_name="Population")
    osm_id = models.CharField(max_length=40, blank=True, verbose_name="Identifiant OpenStreetMap")
    service_disponible = models.BooleanField(default=False, verbose_name="Service KLATA disponible")

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.nom)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.nom


class Commune(StandardModel):
    """Commune (ou sous-préfecture) d'une ville : les 13 du district d'Abidjan en V1."""

    class Meta:
        verbose_name = "Commune"
        verbose_name_plural = "Communes"
        ordering = ['ville', 'nom']
        constraints = [
            models.UniqueConstraint(fields=['ville', 'nom'], name='commune_unique_par_ville'),
        ]

    ville = models.ForeignKey(Ville, on_delete=models.PROTECT, related_name='communes', verbose_name="Ville")
    nom = models.CharField(max_length=120, verbose_name="Nom")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True, verbose_name="Latitude")
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True, verbose_name="Longitude")
    osm_id = models.CharField(max_length=40, blank=True, verbose_name="Identifiant OpenStreetMap")

    def __str__(self):
        return f"{self.nom} ({self.ville})"
