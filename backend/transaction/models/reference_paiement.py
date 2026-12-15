from django.db import models


class ReferencePaiement(models.Model):
    """
    Chaque demande de paiement créée chez le prestataire. Garder l'historique permet
    de reconnaître un paiement fait avec un ancien lien (double clic, nouvel
    essai) au lieu de le perdre, et de repérer les paiements en double à
    rembourser.
    """

    class Meta:
        verbose_name = "Référence de paiement"
        verbose_name_plural = "Références de paiement"
        ordering = ['-created_at']

    STATUT_CHOICES = [
        ('en_attente', 'En attente'),
        ('reussi', 'Réussi'),
        ('echoue', 'Échoué'),
        ('doublon', 'Payé en double : à rembourser'),
    ]

    reference = models.CharField(max_length=100, unique=True, verbose_name="Référence")
    dossier = models.ForeignKey(
        'transaction.Transaction', on_delete=models.PROTECT, null=True, blank=True,
        related_name='references_paiement', verbose_name="Dossier (récompense)",
    )
    lot = models.ForeignKey(
        'transaction.Lot', on_delete=models.PROTECT, null=True, blank=True,
        related_name='references_paiement', verbose_name="Pack multi-documents",
    )
    paiement_declaration = models.ForeignKey(
        'transaction.PaiementDeclaration', on_delete=models.PROTECT, null=True, blank=True,
        related_name='references_paiement', verbose_name="Frais d'annonce",
    )
    montant = models.DecimalField(max_digits=10, decimal_places=2, verbose_name="Montant attendu")
    lien_paiement = models.URLField(max_length=500, blank=True, verbose_name="Lien de paiement")
    # Jèko : identifiant de la demande de paiement (relu pour connaître le statut réel)
    id_prestataire = models.CharField(max_length=64, blank=True, db_index=True,
                                      verbose_name="Identifiant chez le prestataire")
    moyen = models.CharField(max_length=10, blank=True, verbose_name="Moyen de paiement")
    statut = models.CharField(max_length=12, choices=STATUT_CHOICES, default='en_attente', verbose_name="Statut")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créée le")
    traitee_le = models.DateTimeField(null=True, blank=True, verbose_name="Notification reçue le")

    def __str__(self):
        return f"{self.reference} — {self.get_statut_display()}"
