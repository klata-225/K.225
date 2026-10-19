from django.db import models


class Battement(models.Model):
    """
    Dernier passage d'un processus de fond (lancer_taches) : la route de santé
    signale un retard quand il ne bat plus. Une ligne par processus nommé.
    """

    class Meta:
        verbose_name = "Battement de processus"
        verbose_name_plural = "Battements de processus"

    nom = models.CharField(max_length=50, unique=True, verbose_name="Processus")
    derniere_execution = models.DateTimeField(verbose_name="Dernière exécution")

    def __str__(self):
        return f"{self.nom} — {self.derniere_execution:%d/%m/%Y %H:%M}"
