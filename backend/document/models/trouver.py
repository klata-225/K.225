from django.conf import settings
from django.db import models

from base.chiffrement import ChampChiffre

from base.models.utils.standard_model import StandardModel
from base.utils import normaliser_nom, empreinte_numero, upload_documents_trouves, valider_taille_image
from document.models.type_document import TypeDocument


class DeclarationDecouverte(StandardModel):

    class Meta:
        verbose_name = "Déclaration de découverte"
        verbose_name_plural = "Déclarations de découverte"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['type_document', 'statut', 'numero_normalise']),
            models.Index(fields=['type_document', 'statut', 'nom_normalise']),
        ]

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
    # Ce qui est écrit sur le document trouvé
    nom_sur_document = models.CharField(
        max_length=200,
        verbose_name="Nom écrit sur le document"
    )
    numero_document = ChampChiffre(
        max_length=100,
        blank=True,
        verbose_name="Numéro du document"
    )
    # Champ propre au type : nationalité (passeport), catégorie (permis), banque (carte)
    info_complementaire = models.CharField(
        max_length=100,
        blank=True,
        verbose_name="Information complémentaire"
    )
    # Utile pour les passeports ; CNI et permis sont ivoiriens
    pays_delivrance = models.ForeignKey(
        'localisation.Pays',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='+',
        verbose_name="Pays de délivrance"
    )
    photo_document = models.ImageField(
        upload_to=upload_documents_trouves,
        blank=True,
        null=True,
        validators=[valider_taille_image],
        verbose_name="Photo du document (recto)"
    )
    photo_document_verso = models.ImageField(
        upload_to=upload_documents_trouves,
        blank=True,
        null=True,
        validators=[valider_taille_image],
        verbose_name="Photo du document (verso)"
    )
    # Date de naissance inscrite sur la pièce : écarte les homonymes au rapprochement
    date_naissance = models.DateField(
        blank=True,
        null=True,
        verbose_name="Date de naissance inscrite"
    )
    # Contexte de la découverte
    date_decouverte = models.DateField(
        verbose_name="Date de découverte"
    )
    lieu_decouverte = models.CharField(
        max_length=255,
        verbose_name="Lieu de découverte"
    )
    description = models.TextField(
        blank=True,
        verbose_name="Circonstances de la découverte"
    )
    # Frais d'annonce de 100 FCFA (mis à jour par le webhook de paiement)
    frais_payes = models.BooleanField(
        default=False,
        verbose_name="Frais d'annonce payés"
    )
    # Une seule relance quand les frais ne sont pas payés (voir RELANCE_FRAIS_HEURES)
    relance_frais_envoyee = models.BooleanField(default=False, verbose_name="Relance des frais envoyée")
    statut = models.CharField(
        max_length=20,
        choices=STATUT_CHOICES,
        default='en_attente'
    )

    # Annonce jamais réclamée, close automatiquement (voir DECOUVERTE_DUREE_MAX_JOURS)
    expiree_le = models.DateTimeField(null=True, blank=True, verbose_name="Close sans réclamation le")

    # Valeurs normalisées pour le rapprochement (calculées à l'enregistrement)
    numero_normalise = models.CharField(max_length=100, blank=True, editable=False, db_index=True)
    nom_normalise = models.CharField(max_length=200, blank=True, editable=False, db_index=True)

    def save(self, *args, **kwargs):
        self.numero_normalise = empreinte_numero(self.numero_document)
        self.nom_normalise = normaliser_nom(self.nom_sur_document)
        if kwargs.get('update_fields') is not None:
            champs = set(kwargs['update_fields'])
            if champs & {'numero_document', 'nom_sur_document'}:
                champs |= {'numero_normalise', 'nom_normalise'}
            kwargs['update_fields'] = list(champs)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.type_document} trouvé par {self.inventeur} le {self.date_decouverte}"
