from django.conf import settings
from django.db import models

from base.chiffrement import ChampChiffre

from base.models.utils.standard_model import StandardModel
from base.utils import (
    normaliser_nom,
    empreinte_numero,
    upload_pieces_identite,
    valider_taille_image,
    valider_telephone_ci,
)
from document.models.type_document import TypeDocument


def nouvelle_reference_suivi():
    """« PER-7K3Q9X » : lettres et chiffres sans ambiguïté (ni 0/O ni 1/I)."""
    import secrets
    alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    while True:
        reference = 'PER-' + ''.join(secrets.choice(alphabet) for _ in range(6))
        if not DeclarationPerte.objects.filter(reference_suivi=reference).exists():
            return reference


class DeclarationPerte(StandardModel):

    class Meta:
        verbose_name = 'Déclaration de perte'
        verbose_name_plural = 'Déclarations de perte'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['type_document', 'statut', 'numero_normalise']),
            models.Index(fields=['type_document', 'statut', 'nom_normalise']),
        ]

    class StatutChoices(models.TextChoices):
        EN_RECHERCHE = 'en_recherche', 'En recherche de correspondance'
        MATCH_TROUVE = 'match_trouve', 'Correspondance trouvée'
        EN_VERIFICATION = 'en_verification', 'Les deux parties vérifient'
        CONFIRME = 'confirme', 'Double confirmation effectuée'
        CLOTURE = 'cloture', 'Clôturé'

    class TypeChoices(models.TextChoices):
        OCR = 'OCR', 'Par photo'
        MANUEL = 'MANUEL', 'Remplie sans photo'

    # Vide tant que la personne n'a pas de compte : la déclaration est alors
    # rattachée par telephone_contact dès que ce numéro est vérifié par SMS.
    perdant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        verbose_name='Perdant',
        related_name='declarations_perte',
    )
    telephone_contact = models.CharField(
        max_length=20,
        blank=True,
        db_index=True,
        validators=[valider_telephone_ci],
        verbose_name='Téléphone de contact',
    )
    # Une déclaration faite sans compte n'est utilisée (rapprochement, alertes
    # SMS) qu'une fois ce numéro confirmé par un code SMS.
    numero_verifie = models.BooleanField(default=False, verbose_name='Numéro vérifié')
    type_document = models.ForeignKey(
        TypeDocument,
        on_delete=models.PROTECT,
        verbose_name='Type de document perdu',
        related_name='declarations_perte',
    )
    type_declaration = models.CharField(
        max_length=10,
        choices=TypeChoices.choices,
        default=TypeChoices.MANUEL,
        verbose_name='Type de déclaration',
    )
    piece_identite_recto = models.ImageField(
        upload_to=upload_pieces_identite,
        blank=True,
        null=True,
        validators=[valider_taille_image],
        verbose_name="Pièce d'identité recto",
    )
    piece_identite_verso = models.ImageField(
        upload_to=upload_pieces_identite,
        blank=True,
        null=True,
        validators=[valider_taille_image],
        verbose_name="Pièce d'identité verso",
    )
    nom_proprietaire = models.CharField(
        max_length=200, verbose_name='Nom complet du propriétaire'
    )
    numero_document = ChampChiffre(
        max_length=100, blank=True, verbose_name='Numéro du document'
    )
    date_naissance = models.DateField(
        blank=True, null=True, verbose_name='Date de naissance'
    )
    lieu_naissance = models.CharField(
        max_length=250, blank=True, verbose_name='Lieu de naissance'
    )
    # Vide : Côte d'Ivoire ou non précisé ; `lieu_naissance` reste un texte libre
    pays_naissance = models.ForeignKey(
        'localisation.Pays', on_delete=models.PROTECT, null=True, blank=True,
        related_name='+', verbose_name='Pays de naissance',
    )
    # Utile pour les passeports ; CNI et permis sont ivoiriens
    pays_delivrance = models.ForeignKey(
        'localisation.Pays', on_delete=models.PROTECT, null=True, blank=True,
        related_name='+', verbose_name='Pays de délivrance',
    )
    # Champ propre au type : nationalité (passeport), catégorie (permis), banque (carte)
    info_complementaire = models.CharField(
        max_length=100, blank=True, verbose_name='Information complémentaire'
    )
    date_perte = models.DateField(verbose_name='Date de perte')
    lieu_perte = models.CharField(max_length=255, verbose_name='Lieu de perte')
    description_perte = models.TextField(
        blank=True, verbose_name='Description complémentaire'
    )
    statut = models.CharField(
        max_length=20,
        choices=StatutChoices.choices,
        default=StatutChoices.EN_RECHERCHE,
    )
    # Perte restée sans suite : date de l'avertissement envoyé avant sa clôture
    # (PERTE_DUREE_MAX_JOURS), close PERTE_AVERTISSEMENT_JOURS plus tard
    avertie_cloture_le = models.DateTimeField(null=True, blank=True, verbose_name="Avertie de la clôture le")

    # Valeurs normalisées pour le rapprochement (calculées à l'enregistrement)
    numero_normalise = models.CharField(max_length=100, blank=True, editable=False, db_index=True)
    # Numéro de suivi donné au déclarant : suivre sa déclaration sans compte (avec son téléphone)
    reference_suivi = models.CharField(max_length=12, unique=True, null=True, blank=True, editable=False,
                                       verbose_name="Numéro de suivi")
    nom_normalise = models.CharField(max_length=200, blank=True, editable=False, db_index=True)

    # Découvertes déjà signalées au propriétaire (une seule alerte par pièce)
    decouvertes_signalees = models.ManyToManyField(
        'document.DeclarationDecouverte',
        blank=True,
        related_name='pertes_alertees',
        verbose_name='Découvertes signalées',
    )

    def save(self, *args, **kwargs):
        if not self.reference_suivi:
            self.reference_suivi = nouvelle_reference_suivi()
        self.numero_normalise = empreinte_numero(self.numero_document)
        self.nom_normalise = normaliser_nom(self.nom_proprietaire)
        if kwargs.get('update_fields') is not None:
            champs = set(kwargs['update_fields'])
            if champs & {'numero_document', 'nom_proprietaire'}:
                champs |= {'numero_normalise', 'nom_normalise'}
            kwargs['update_fields'] = list(champs)
        super().save(*args, **kwargs)

    def __str__(self):
        return (
            f'{self.type_document} perdu par {self.nom_proprietaire} le'
            f' {self.date_perte}'
        )
