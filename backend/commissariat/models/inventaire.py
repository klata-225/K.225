from django.db import models

from commissariat.models.agent import Agent
from commissariat.models.commissariat import Commissariat


class Inventaire(models.Model):
    """
    Contrôle périodique du coffre : l'agent coche les pièces réellement
    présentes. Toute pièce du registre absente du coffre est signalée.
    """

    class Meta:
        verbose_name = "Inventaire"
        verbose_name_plural = "Inventaires des postes"
        ordering = ['-created_at']

    commissariat = models.ForeignKey(
        Commissariat, on_delete=models.PROTECT, related_name='inventaires', verbose_name="Poste",
    )
    agent = models.ForeignKey(Agent, on_delete=models.PROTECT, related_name='inventaires', verbose_name="Agent")
    pieces_attendues = models.PositiveIntegerField(verbose_name="Pièces en garde au registre")
    # Identifiants des dépôts du registre absents du coffre
    manquants = models.JSONField(default=list, blank=True, verbose_name="Dépôts manquants")
    commentaire = models.TextField(blank=True, verbose_name="Commentaire")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Fait le")

    @property
    def conforme(self):
        return not self.manquants

    def __str__(self):
        return f"Inventaire {self.commissariat} du {self.created_at:%d/%m/%Y}"
