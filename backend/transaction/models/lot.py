from django.conf import settings
from django.db import models

from base.models.utils.standard_model import StandardModel


class Lot(StandardModel):
    """
    Pack multi-documents : au moins PACK_MIN_DOCUMENTS pièces d'un même
    propriétaire, trouvées par une même personne, payées en une fois au prix
    du pack (somme des prix en pack des pièces, plafonnée à PACK_PLAFOND, dont
    PACK_TAUX_POLICE % pour la police et PACK_TAUX_KLATA % pour KLATA, le reste
    à l'inventeur). Les montants sont figés à la création du pack. Le prix est
    réparti entre les dossiers au prorata de leurs prix en pack ; chaque pièce suit ensuite son propre circuit
    (dépôt, restitution, libération de sa part).
    """

    class Meta:
        verbose_name = "Pack multi-documents"
        verbose_name_plural = "Packs multi-documents"
        ordering = ['-created_at']

    STATUT_CHOICES = [
        ('en_attente', 'En attente de paiement'),
        ('paye', 'Payé'),
        ('dissous', 'Dissous (retour au tarif unitaire)'),
    ]

    perdant = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='lots_payes', verbose_name='Propriétaire'
    )
    inventeur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='lots_trouves', verbose_name='Inventeur'
    )
    montant_recompense = models.DecimalField(max_digits=10, decimal_places=2, verbose_name="Prix du pack")
    commission_klata = models.DecimalField(max_digits=10, decimal_places=2, verbose_name="Commission KLATA")
    part_police = models.DecimalField(max_digits=10, decimal_places=2, default=0, verbose_name="Part de la police")
    montant_inventeur = models.DecimalField(max_digits=10, decimal_places=2, verbose_name="Part de l'inventeur")
    # Tarifs unitaires d'origine, rétablis si le pack est dissous :
    # {id_dossier: [récompense, commission, part de l'inventeur, part de la police]}
    montants_unitaires = models.JSONField(default=dict, verbose_name="Tarifs unitaires d'origine")
    statut = models.CharField(max_length=12, choices=STATUT_CHOICES, default='en_attente', verbose_name="Statut")
    reference_genius = models.CharField(max_length=100, blank=True, null=True, verbose_name="Référence courante")
    lien_paiement = models.URLField(max_length=500, blank=True, null=True, verbose_name="Lien de paiement")
    date_paiement = models.DateTimeField(blank=True, null=True, verbose_name="Date du paiement")

    @property
    def part_klata_brute(self):
        """Ce que KLATA encaisse avant de reverser sa part à la police."""
        return self.commission_klata + self.part_police

    def __str__(self):
        return f"Pack {self.pk} — {self.montant_recompense} FCFA — {self.get_statut_display()}"
