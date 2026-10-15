from django.db import models
from django.utils.text import slugify

from base.models.utils.standard_model import StandardModel


def cle_recherche(nom):
    """« M'Bahiakro » → « mbahiakro » : comparaison sans accents ni casse."""
    return slugify(nom or '')


class Pays(models.Model):
    """
    Pays au sens de la norme ISO 3166-1 (249 codes). Sert pour la nationalité,
    le pays de délivrance d'une pièce et le pays de naissance. Le code alpha-2
    (« CI », « FR ») est la clé : c'est lui qui circule dans l'API.
    """

    class Meta:
        verbose_name = "Pays"
        verbose_name_plural = "Pays"
        ordering = ['nom']

    code = models.CharField(max_length=2, primary_key=True, verbose_name="Code ISO alpha-2")
    code_alpha3 = models.CharField(max_length=3, unique=True, verbose_name="Code ISO alpha-3")
    nom = models.CharField(max_length=100, verbose_name="Nom")

    def __str__(self):
        return self.nom


class District(StandardModel):
    """
    District de Côte d'Ivoire (14, dont les districts autonomes d'Abidjan et
    de Yamoussoukro, qui n'ont pas de région : leurs départements y sont
    rattachés directement).
    """

    class Meta:
        verbose_name = "District"
        verbose_name_plural = "Districts"
        ordering = ['nom']

    nom = models.CharField(max_length=120, unique=True, verbose_name="Nom")
    autonome = models.BooleanField(default=False, verbose_name="District autonome")
    code_iso = models.CharField(max_length=6, blank=True, verbose_name="Code ISO 3166-2")
    osm_id = models.CharField(max_length=40, blank=True, verbose_name="Identifiant OpenStreetMap")

    def __str__(self):
        return self.nom


class Region(StandardModel):

    class Meta:
        verbose_name = "Région"
        verbose_name_plural = "Régions"
        ordering = ['nom']

    district = models.ForeignKey(District, on_delete=models.PROTECT, related_name='regions', verbose_name="District")
    nom = models.CharField(max_length=120, unique=True, verbose_name="Nom")
    osm_id = models.CharField(max_length=40, blank=True, verbose_name="Identifiant OpenStreetMap")

    def __str__(self):
        return self.nom


class Departement(StandardModel):
    """
    Département. `district` est toujours renseigné ; `region` est vide pour
    les départements des districts autonomes (Abidjan, Yamoussoukro).
    """

    class Meta:
        verbose_name = "Département"
        verbose_name_plural = "Départements"
        ordering = ['nom']

    district = models.ForeignKey(District, on_delete=models.PROTECT, related_name='departements',
                                 verbose_name="District")
    region = models.ForeignKey(Region, on_delete=models.PROTECT, null=True, blank=True,
                               related_name='departements', verbose_name="Région")
    nom = models.CharField(max_length=120, unique=True, verbose_name="Nom")
    osm_id = models.CharField(max_length=40, blank=True, verbose_name="Identifiant OpenStreetMap")

    def __str__(self):
        return self.nom


class SousPrefecture(StandardModel):
    """
    Sous-préfecture, ou commune de plein exercice d'Abidjan (Abobo, Cocody...),
    qui tient lieu de sous-préfecture dans le district autonome.
    """

    class Meta:
        verbose_name = "Sous-préfecture"
        verbose_name_plural = "Sous-préfectures"
        ordering = ['nom']
        constraints = [
            models.UniqueConstraint(fields=['departement', 'nom'], name='sous_prefecture_unique_par_departement'),
        ]

    class TypeChoices(models.TextChoices):
        SOUS_PREFECTURE = 'sous_prefecture', 'Sous-préfecture'
        COMMUNE = 'commune', 'Commune'

    departement = models.ForeignKey(Departement, on_delete=models.PROTECT, related_name='sous_prefectures',
                                    verbose_name="Département")
    nom = models.CharField(max_length=120, verbose_name="Nom")
    type = models.CharField(max_length=20, choices=TypeChoices.choices, default=TypeChoices.SOUS_PREFECTURE,
                            verbose_name="Type")
    # Nom sans accents ni casse, pour l'autocomplétion
    nom_recherche = models.CharField(max_length=140, blank=True, editable=False, db_index=True)
    osm_id = models.CharField(max_length=40, blank=True, verbose_name="Identifiant OpenStreetMap")

    def save(self, *args, **kwargs):
        self.nom_recherche = cle_recherche(self.nom)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.nom} ({self.departement})"
