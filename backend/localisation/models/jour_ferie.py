from django.db import models


class JourFerie(models.Model):
    """
    Jour férié en Côte d'Ivoire : il ne compte pas dans le délai de dépôt.
    Les fêtes musulmanes (Tabaski, fin du Ramadan, Maouloud, Nuit du Destin)
    dépendent de l'observation de la lune : à ajouter dans l'administration
    dès l'annonce officielle.
    """

    class Meta:
        verbose_name = "Jour férié"
        verbose_name_plural = "Jours fériés"
        ordering = ['date']

    date = models.DateField(unique=True, verbose_name="Date")
    libelle = models.CharField(max_length=120, verbose_name="Libellé")

    def __str__(self):
        return f"{self.date:%d/%m/%Y} — {self.libelle}"
