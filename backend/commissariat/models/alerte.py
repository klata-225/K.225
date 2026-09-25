from django.db import models

from base.models.utils.standard_model import StandardModel
from commissariat.models.agent import Agent


class Alerte(StandardModel):
    """Alerte urgente saisie par un agent (pièce recherchée en priorité)."""

    class Meta:
        verbose_name = "Alerte urgente"
        verbose_name_plural = "Alertes urgentes"
        ordering = ['-created_at']

    GRAVITE_CHOICES = [
        ('CRITIQUE', 'Critique'),
        ('HAUTE', 'Haute'),
        ('MOYENNE', 'Moyenne'),
    ]
    STATUT_CHOICES = [
        ('active', 'Alerte active'),
        ('en_cours', 'Recherche en cours'),
        ('localise', 'Localisé'),
    ]
    # Récompense affichée selon la gravité (grille du frontend)
    RECOMPENSES = {'CRITIQUE': 20000, 'HAUTE': 10000, 'MOYENNE': 5000}

    type_document = models.CharField(max_length=100, verbose_name="Type de document")
    nom_proprietaire = models.CharField(max_length=200, verbose_name="Nom du propriétaire")
    date_perte = models.DateField(verbose_name="Date de perte")
    lieu_perte = models.CharField(max_length=255, blank=True, verbose_name="Lieu de perte")
    motif = models.TextField(verbose_name="Motif de l'urgence")
    gravite = models.CharField(max_length=10, choices=GRAVITE_CHOICES, verbose_name="Gravité")
    statut = models.CharField(max_length=10, choices=STATUT_CHOICES, default='active', verbose_name="Statut")
    agent = models.ForeignKey(Agent, on_delete=models.PROTECT, related_name='alertes', verbose_name="Créée par")
    # Pièce déclarée volée à la police : si elle est déposée au guichet, le dossier passe en litige
    est_vol = models.BooleanField(default=False, verbose_name="Déclarée volée")

    @property
    def code(self):
        return f"URG-{self.pk:03d}" if self.pk else ''

    @property
    def recompense(self):
        return self.RECOMPENSES.get(self.gravite, 0)

    def __str__(self):
        return f"{self.code} — {self.type_document} — {self.nom_proprietaire}"
