from django.db import models
from django.conf import settings
from base.models.utils.standard_model import StandardModel

# Create your models here.

class Notification(StandardModel):

    class Meta:
        verbose_name = "Notification"
        verbose_name_plural = "Notifications"
        ordering = ['-created_at']

    TYPE_CHOICES = [
        ('MATCH',         'Correspondance trouvée'),
        ('CONFIRMATION',  'Double confirmation'),
        ('PAIEMENT',      'Paiement effectué'),
        ('SEQUESTRE',     'Séquestre reçu'),
        ('LIBERATION',    'Récompense libérée'),
        ('RDV',           'Rendez-vous commissariat'),
    ]

    CANAL_CHOICES = [
        ('SMS',        'SMS'),
        ('PUSH',       'Push Firebase'),
        ('LES_DEUX',   'SMS + Push'),
    ]

    destinataire = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications'
    )
    titre = models.CharField(max_length=100)
    message = models.TextField()
    type_notif = models.CharField(
        max_length=20,
        choices=TYPE_CHOICES
    )
    canal = models.CharField(
        max_length=10,
        choices=CANAL_CHOICES,
        default='LES_DEUX'
    )
    is_read = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.type_notif} → {self.destinataire} — {self.created_at}"