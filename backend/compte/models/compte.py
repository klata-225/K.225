from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models

from base.utils import (
    normaliser_telephone,
    upload_pieces_identite,
    valider_taille_image,
    valider_telephone_ci,
)


class CompteManager(UserManager):
    """
    Le téléphone est l'identifiant de connexion. Le champ 'username'
    hérité d'AbstractUser reçoit une copie du téléphone.
    """

    def _create_user(self, telephone, password, **extra_fields):
        if not telephone:
            raise ValueError("Le numéro de téléphone est obligatoire.")
        telephone = normaliser_telephone(telephone)
        extra_fields.setdefault('username', telephone)
        compte = self.model(telephone=telephone, **extra_fields)
        if password:
            compte.set_password(password)
        else:
            compte.set_unusable_password()
        compte.save(using=self._db)
        return compte

    def create_user(self, telephone=None, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', False)
        extra_fields.setdefault('is_superuser', False)
        return self._create_user(telephone, password, **extra_fields)

    def create_superuser(self, telephone=None, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_verified', True)
        if extra_fields.get('is_staff') is not True or extra_fields.get('is_superuser') is not True:
            raise ValueError("Un superutilisateur doit avoir is_staff=True et is_superuser=True.")
        return self._create_user(telephone, password, **extra_fields)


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

    objects = CompteManager()

    telephone = models.CharField(
        max_length=20,
        unique=True,
        validators=[valider_telephone_ci],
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
        max_length=255,
        blank=True,
        verbose_name="Commune ou Adresse"
    )
    piece_identite_recto = models.ImageField(
        upload_to=upload_pieces_identite,
        blank=True,
        null=True,
        validators=[valider_taille_image],
        verbose_name="Pièce d'identité recto"
    )
    piece_identite_verso = models.ImageField(
        upload_to=upload_pieces_identite,
        blank=True,
        null=True,
        validators=[valider_taille_image],
        verbose_name="Pièce d'identité verso"
    )
    is_verified = models.BooleanField(
        default=False,
        verbose_name="Téléphone vérifié"
    )
    identite_verifiee = models.BooleanField(
        default=False,
        verbose_name="Pièce d'identité vérifiée par KLATA",
        help_text="Obligatoire avant de verser un retrait.",
    )
    identite_verifiee_le = models.DateTimeField(null=True, blank=True, verbose_name="Identité vérifiée le")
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
        return f"{self.telephone} — {self.type_compte or 'sans type'}"

    def save(self, *args, **kwargs):
        self.telephone = normaliser_telephone(self.telephone)
        if not self.username:
            self.username = self.telephone
        super().save(*args, **kwargs)
