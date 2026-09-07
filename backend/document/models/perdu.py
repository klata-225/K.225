from django.db import models
from django.conf import settings
from backend.base.models.utils.standard_model import StandardModel
from document.models.type_document import TypeDocument


class DeclarationPerte(StandardModel):

    class Meta:
        verbose_name = "Déclaration de perte"
        verbose_name_plural = "Déclarations de perte"

    STATUT_CHOICES = [
        ('en_recherche',   'En recherche de correspondance'),
        ('match_trouve',   'Correspondance trouvée'),
        ('en_verification','Les deux parties vérifient'),
        ('confirme',       'Double confirmation effectuée'),
        ('cloture',        'Clôturé'),
    ]

    # Le perdant s'inscrit APRES avoir trouvé une correspondance
    # donc null=True au départ
    perdant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name="Perdant",
        related_name='declarations_perte'
    )

    type_document = models.ForeignKey(
        TypeDocument,
        on_delete=models.PROTECT,
        verbose_name="Type de document perdu",
        related_name='declarations_perte'
    )

    # Infos sur le document perdu
    numero_document = models.CharField(
        max_length=100,
        blank=True,   # optionnel - peut ne pas s'en souvenir
        verbose_name="Numéro du document"
    )

    # Infos du propriétaire pour que l'inventeur puisse vérifier
    nom_proprietaire = models.CharField(
        max_length=200,
        verbose_name="Nom complet du propriétaire"
    )
    date_naissance = models.DateField(
        verbose_name="Date de naissance"
    )
    lieu_naissance = models.CharField(
        max_length=200,
        verbose_name="Lieu de naissance"
    )
    taille_approx = models.CharField(
        max_length=10,
        blank=True,
        verbose_name="Taille approximative (ex: 1m75)"
    )

    # Contexte de la perte
    date_perte = models.DateField(
        verbose_name="Date de perte"
    )
    lieu_perte = models.CharField(
        max_length=255,
        verbose_name="Lieu de perte"
    )
    description_perte = models.TextField(
        blank=True,
        verbose_name="Description complémentaire"
    )

    statut = models.CharField(
        max_length=20,
        choices=STATUT_CHOICES,
        default='en_recherche'
    )

    def __str__(self):
        return f"{self.type_document} perdu par {self.nom_proprietaire} le {self.date_perte}"