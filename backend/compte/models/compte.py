import hashlib
import hmac
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import AbstractUser, UserManager
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone

from base.utils import generer_code_numerique, upload_pieces_identite, valider_taille_image

valider_telephone_ci = RegexValidator(
    regex=r'^\+225\d{10}$',
    message="Le numéro doit être au format +225 suivi de 10 chiffres.",
)


def normaliser_telephone(valeur):
    """'+225 07 00 00 00 01' -> '+2250700000001'."""
    return ''.join(valeur.split()).replace('-', '').replace('.', '') if valeur else valeur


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
    # Seule l'empreinte du code OTP est stockée, jamais le code en clair.
    otp_hash = models.CharField(
        max_length=64,
        blank=True,
        default='',
        verbose_name="Empreinte du code OTP"
    )
    otp_expires = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Expiration OTP"
    )
    otp_envoye_le = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Dernier envoi OTP"
    )
    otp_tentatives = models.PositiveSmallIntegerField(
        default=0,
        verbose_name="Tentatives OTP échouées"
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
        return f"{self.telephone} — {self.type_compte or 'sans type'}"

    def save(self, *args, **kwargs):
        self.telephone = normaliser_telephone(self.telephone)
        if not self.username:
            self.username = self.telephone
        super().save(*args, **kwargs)

    @staticmethod
    def _empreinte_otp(code):
        return hmac.new(
            settings.SECRET_KEY.encode(), str(code).encode(), hashlib.sha256
        ).hexdigest()

    def peut_renvoyer_otp(self):
        if not self.otp_envoye_le:
            return True
        delai = timedelta(seconds=settings.OTP_DELAI_RENVOI_SECONDES)
        return timezone.now() >= self.otp_envoye_le + delai

    def generer_otp(self):
        code = generer_code_numerique(settings.OTP_LONGUEUR)
        maintenant = timezone.now()
        self.otp_hash = self._empreinte_otp(code)
        self.otp_expires = maintenant + timedelta(minutes=settings.OTP_VALIDITE_MINUTES)
        self.otp_envoye_le = maintenant
        self.otp_tentatives = 0
        self.save(update_fields=['otp_hash', 'otp_expires', 'otp_envoye_le', 'otp_tentatives'])
        return code

    def verifier_otp(self, code):
        """
        Vérifie le code. Après OTP_TENTATIVES_MAX échecs, le code est invalidé
        et il faut en redemander un. Le code est effacé une fois utilisé.
        """
        if not self.otp_hash or not self.otp_expires or timezone.now() >= self.otp_expires:
            return False
        if self.otp_tentatives >= settings.OTP_TENTATIVES_MAX:
            return False
        if hmac.compare_digest(self.otp_hash, self._empreinte_otp(code)):
            self.otp_hash = ''
            self.otp_expires = None
            self.otp_tentatives = 0
            self.is_verified = True
            self.save(update_fields=['otp_hash', 'otp_expires', 'otp_tentatives', 'is_verified'])
            return True
        self.otp_tentatives += 1
        if self.otp_tentatives >= settings.OTP_TENTATIVES_MAX:
            self.otp_hash = ''
            self.otp_expires = None
        self.save(update_fields=['otp_hash', 'otp_expires', 'otp_tentatives'])
        return False
