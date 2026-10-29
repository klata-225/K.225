from django.conf import settings
from django.db import models

from base.models.utils.standard_model import StandardModel
from commissariat.models.commissariat import Commissariat


class Agent(StandardModel):
    """
    Profil policier rattaché à un compte KLATA. Créé uniquement par
    l'administration, avec un mot de passe provisoire : l'agent se connecte
    au guichet avec son matricule et ce mot de passe, qu'il change aussitôt.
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

    # Connexion au guichet par matricule et mot de passe (commissariat/connexion.py)
    mot_de_passe_provisoire = models.BooleanField(
        default=True,
        verbose_name="Mot de passe provisoire",
        help_text="L'agent doit le changer à sa prochaine connexion avant d'accéder au guichet.",
    )
    echecs_connexion = models.PositiveSmallIntegerField(default=0, verbose_name="Essais faux consécutifs")
    bloque_jusqu_au = models.DateTimeField(null=True, blank=True, verbose_name="Connexion bloquée jusqu'au")

    def __str__(self):
        return f"{self.get_grade_display()} {self.nom} ({self.matricule})"
