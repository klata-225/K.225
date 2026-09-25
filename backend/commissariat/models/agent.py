from django.conf import settings
from django.db import models

from base.models.utils.standard_model import StandardModel
from commissariat.models.commissariat import Commissariat


class Agent(StandardModel):
    """
    Profil policier rattaché à un compte KLATA. Créé uniquement par
    l'administration : l'agent se connecte ensuite par SMS avec son téléphone.
    """

    class Meta:
        verbose_name = "Agent"
        verbose_name_plural = "Agents"
        ordering = ['commissariat', 'nom']

    GRADE_CHOICES = [
        ('COMMISSAIRE_PRINCIPAL', 'Commissaire Principal'),
        ('COMMISSAIRE', 'Commissaire de Police'),
        ('OFFICIER', 'Officier de Police'),
        ('LIEUTENANT', 'Lieutenant de Police'),
        ('SERGENT_CHEF', 'Sergent-Chef de Police'),
        ('SERGENT', 'Sergent de Police'),
    ]

    compte = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='agent',
        verbose_name="Compte",
    )
    matricule = models.CharField(max_length=30, unique=True, verbose_name="Matricule")
    nom = models.CharField(max_length=150, verbose_name="Nom et prénoms")
    grade = models.CharField(max_length=30, choices=GRADE_CHOICES, verbose_name="Grade")
    commissariat = models.ForeignKey(
        Commissariat,
        on_delete=models.PROTECT,
        related_name='agents',
        verbose_name="Poste d'affectation",
    )

    def __str__(self):
        return f"{self.get_grade_display()} {self.nom} ({self.matricule})"
