from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone
from datetime import timedelta


class Compte(AbstractUser):

    class Meta:
        verbose_name = "Compte"
        verbose_name_plural = "Comptes"

    TYPE_CHOICES = [
        ('INVENTEUR', 'Inventeur'),
        ('PERDANT',   'Perdant'),
    ]
    USERNAME_FIELD = 'username'  # ← change telephone par username
    REQUIRED_FIELDS = []

    # Téléphone devient l'identifiant principal
    telephone = models.CharField(
        max_length=20,
        unique=True,
        blank=True,
        null=True,
        verbose_name="Numéro de téléphone"
    )

    type_compte = models.CharField(
        max_length=20,
        choices=TYPE_CHOICES,
        verbose_name="Type de compte"
    )

    ville = models.CharField(
        max_length=100,
        blank=True,
        verbose_name="Ville"
    )

    photo_profil = models.ImageField(
        upload_to='profils/',
        blank=True,
        null=True,
        verbose_name="Photo de profil"
    )

    # OTP
    otp_code = models.CharField(
        max_length=6,
        blank=True,
        null=True,
        verbose_name="Code OTP"
    )
    otp_expires = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Expiration OTP"
    )

    is_verified = models.BooleanField(
        default=False,
        verbose_name="Téléphone vérifié"
    )
      # Correction conflit Django ← ajoute ici
    groups = models.ManyToManyField(
        'auth.Group',
        blank=True,
        related_name='comptes',
        verbose_name="Groupes"
    )
    user_permissions = models.ManyToManyField(
        'auth.Permission',
        blank=True,
        related_name='comptes',
        verbose_name="Permissions"
    )

    # Téléphone comme identifiant principal
    USERNAME_FIELD = 'telephone'
    REQUIRED_FIELDS = ['username', 'type_compte']

    def __str__(self):
        return f"{self.telephone} — {self.type_compte}"

    def generer_otp(self):
        """
        Génère un code OTP de 6 chiffres
        valable 5 minutes.
        """
        import random
        self.otp_code = str(random.randint(100000, 999999))
        self.otp_expires = timezone.now() + timedelta(minutes=5)
        self.save()
        return self.otp_code

    def otp_est_valide(self, code):
        """
        Vérifie si le code OTP entré
        est correct et non expiré.
        """
        return (
            self.otp_code == code and
            self.otp_expires and
            timezone.now() < self.otp_expires
        )