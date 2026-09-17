from django import forms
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

    USERNAME_FIELD = 'telephone'
    REQUIRED_FIELDS = []

    telephone = forms.CharField(
        max_length=20,
        unique=True,
        blank=True,
        verbose_name="Numéro de téléphone"
    )
    
    type_compte = models.CharField(
        max_length=20,
        choices=TYPE_CHOICES,
        blank=True,
        verbose_name="Type de compte"
    )
    ville = models.CharField(
        max_length=100,
        blank=True,
        verbose_name="Ville"
    )
    adresse = models.CharField(
        max_length=100,
        blank=True,
        verbose_name="Commune ou Adresse"
    
    )
    piece_identite_recto = models.ImageField(
    upload_to='pieces_identite/',
    blank=True,
    null=True,
    verbose_name="Pièce d'identité recto"
    )
    piece_identite_verso = models.ImageField(
    upload_to='pieces_identite/',
    blank=True,
    null=True,
    verbose_name="Pièce d'identité verso"
    )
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

    def __str__(self):
        return f"{self.username} — {self.type_compte}"

    def generer_otp(self):
        import random
        self.otp_code = str(random.randint(100000, 999999))
        self.otp_expires = timezone.now() + timedelta(minutes=5)
        self.save()
        return self.otp_code

    def otp_est_valide(self, code):
        return (
            self.otp_code == code and
            self.otp_expires and
            timezone.now() < self.otp_expires
        )