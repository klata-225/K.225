from django.db import models


class EnvoiSMS(models.Model):
    """
    File d'envoi des SMS de notification : chaque SMS est enregistré avec
    l'opération qui le déclenche, envoyé par la tâche de fond (lancer_taches,
    chaque minute), jamais pendant la requête, puis relancé en cas d'échec
    (prestataire indisponible, réseau) au lieu d'être perdu. Le texte est
    vidé une fois le SMS envoyé (il contient des codes DEP ou RET).
    Les codes OTP (connexion, retrait) ne passent pas par la file : la
    personne attend le code.
    """

    class Meta:
        verbose_name = "Envoi de SMS"
        verbose_name_plural = "File d'envoi des SMS"
        ordering = ['-created_at']
        indexes = [models.Index(fields=['statut', 'prochain_essai'])]

    STATUT_CHOICES = [
        ('en_attente', 'En attente'),
        ('envoye', 'Envoyé'),
        ('abandonne', 'Abandonné après plusieurs échecs'),
    ]

    telephone = models.CharField(max_length=25, verbose_name="Téléphone")
    texte = models.TextField(verbose_name="Texte")
    statut = models.CharField(max_length=12, choices=STATUT_CHOICES, default='en_attente', verbose_name="Statut")
    tentatives = models.PositiveSmallIntegerField(default=0, verbose_name="Tentatives")
    prochain_essai = models.DateTimeField(null=True, blank=True, verbose_name="Prochain essai")
    derniere_erreur = models.CharField(max_length=255, blank=True, verbose_name="Dernière erreur")
    envoye_le = models.DateTimeField(null=True, blank=True, verbose_name="Envoyé le")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")

    def __str__(self):
        return f"SMS {self.telephone} — {self.get_statut_display()}"
