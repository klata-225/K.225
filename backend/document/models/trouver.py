from django.db import models
from django.conf import settings
from backend.base.models.utils.standard_model import StandardModel
from document.models.type_document import TypeDocument


class DeclarationDecouverte(StandardModel):

    class Meta:
        verbose_name = "Déclaration de découverte"
        verbose_name_plural = "Déclarations de découverte"

    STATUT_CHOICES = [
        ('en_attente', 'En attente de correspondance'),
        ('matche',     'Correspondance trouvée'),
        ('cloture',    'Clôturé'),
    ]

    # Qui a trouvé le document
    inventeur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='declarations_decouverte'
    )

    # Quel type de document
    type_document = models.ForeignKey(
        TypeDocument,
        on_delete=models.PROTECT,
        verbose_name="Type de document",
        related_name='declarations_decouverte'
    )

    # Infos sur le document trouvé
    numero_document = models.CharField(
        max_length=100,
        verbose_name="Numéro du document"
    )
    nom_sur_document = models.CharField(
        max_length=200,
        verbose_name="Nom visible sur le document"
    )

    # Contexte de la découverte
    date_decouverte = models.DateField(
        verbose_name="Date de découverte"
    )
    lieu_decouverte = models.CharField(
        max_length=255,
        verbose_name="Lieu de découverte"
    )

    # Photo du document (optionnel, pour vérification)
    photo_document = models.ImageField(
        upload_to='documents/trouves/',
        blank=True,
        null=True,
        verbose_name="Photo du document"
    )

    statut = models.CharField(
        max_length=20,
        choices=STATUT_CHOICES,
        default='en_attente'
    )

    def __str__(self):
        return f"{self.type_document} trouvé par {self.inventeur} le {self.date_decouverte}"