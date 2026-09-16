from django.db import models
from django.conf import settings
from backend.base.models.utils.standard_model import StandardModel
from backend.document.models.type_document import TypeDocument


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
    # Contexte de la découverte
    date_decouverte = models.DateField(
        verbose_name="Date de découverte"
    )
    lieu_decouverte = models.CharField(
        max_length=255,
        verbose_name="Lieu de découverte"
    )
    description_perte = models.TextField(
            blank=True,
            verbose_name="Description complémentaire"
        )    
    statut = models.CharField(
                max_length=20,
                choices=STATUT_CHOICES,
                default='en_attente'
    )


    def __str__(self):
        return f"{self.type_document} trouvé par {self.inventeur} le {self.date_decouverte}"