from django.db import models


class CodeOTP(models.Model):
    """
    Code de connexion envoyé par SMS. Le compte n'est créé qu'une fois un code
    vérifié ; les envois et les échecs sont comptés par numéro pour bloquer
    les abus (SMS en masse, essais répétés).
    """

    class Meta:
        verbose_name = "Code OTP"
        verbose_name_plural = "Codes OTP"
        ordering = ['-created_at']
        indexes = [models.Index(fields=['telephone', 'created_at'])]

    USAGE_CHOICES = [
        ('connexion', 'Connexion'),
        ('retrait', 'Retrait vers un autre numéro'),
    ]

    telephone = models.CharField(max_length=20, verbose_name="Téléphone")
    # Un code ne sert qu'à l'usage pour lequel il a été envoyé
    usage = models.CharField(max_length=10, choices=USAGE_CHOICES, default='connexion', verbose_name="Usage")
    # Seule l'empreinte du code est stockée, jamais le code en clair.
    code_hash = models.CharField(max_length=64, verbose_name="Empreinte du code")
    expire_le = models.DateTimeField(verbose_name="Expiration")
    tentatives = models.PositiveSmallIntegerField(default=0, verbose_name="Essais échoués")
    utilise = models.BooleanField(default=False, verbose_name="Utilisé ou invalidé")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Envoyé le")

    def __str__(self):
        return f"{self.telephone} — {self.created_at:%d/%m/%Y %H:%M}"
