from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from base.models.utils.standard_model import StandardModel


class Temoignage(StandardModel):
    """
    Avis laissé par l'une des deux parties une fois la pièce restituée.
    Un seul avis par personne et par dossier ; l'administration peut le masquer.
    """

    class Meta:
        verbose_name = "Témoignage"
        verbose_name_plural = "Témoignages"
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['dossier', 'auteur'], name='un_temoignage_par_partie'),
        ]

    ROLE_CHOICES = [
        ('PROPRIETAIRE', 'Propriétaire'),
        ('INVENTEUR', 'A trouvé la pièce'),
    ]

    dossier = models.ForeignKey(
        'transaction.Transaction', on_delete=models.PROTECT, related_name='temoignages', verbose_name="Dossier"
    )
    auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='temoignages', verbose_name="Auteur"
    )
    role = models.CharField(max_length=15, choices=ROLE_CHOICES, verbose_name="Rôle dans le dossier")
    note = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)], verbose_name="Note (1 à 5)"
    )
    texte = models.TextField(max_length=1000, verbose_name="Témoignage")
    publie = models.BooleanField(default=True, verbose_name="Publié")

    @property
    def nom_affiche(self):
        """Prénom et initiale du nom, jamais le nom complet ni le téléphone."""
        prenom = (self.auteur.first_name or '').strip()
        nom = (self.auteur.last_name or '').strip()
        if prenom:
            return f"{prenom} {nom[0]}." if nom else prenom
        return "Utilisateur KLATA"

    def __str__(self):
        return f"{self.nom_affiche} — {self.note}/5"
