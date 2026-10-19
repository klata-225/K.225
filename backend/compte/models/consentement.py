from django.conf import settings
from django.db import models


class Consentement(models.Model):
    """
    Accord donné aux conditions d'utilisation (loi n° 2013-450) : preuve de
    l'accord, version acceptée et date. L'adresse IP est tronquée (réseau /24
    en IPv4, /48 en IPv6) : elle situe l'accord sans identifier l'appareil.
    """

    class Meta:
        verbose_name = "Consentement"
        verbose_name_plural = "Consentements"
        ordering = ['-accepte_le']

    compte = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='consentements', verbose_name="Compte"
    )
    version = models.CharField(max_length=20, verbose_name="Version des conditions")
    accepte_le = models.DateTimeField(auto_now_add=True, verbose_name="Accepté le")
    adresse_ip = models.CharField(max_length=45, blank=True, verbose_name="Adresse IP (tronquée)")

    def __str__(self):
        return f"{self.compte} — CGU {self.version} — {self.accepte_le:%d/%m/%Y}"
