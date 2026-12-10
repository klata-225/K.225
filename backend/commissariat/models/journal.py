from django.db import models


class JournalGuichet(models.Model):
    """
    Journal d'audit des actes du guichet (dépôt, vérification d'identité,
    décharge, restitution, transfert). Chaque ligne contient l'empreinte de la
    précédente : modifier ou supprimer une ligne casse la chaîne, ce que
    détecte la commande verifier_journal. Aucune modification par l'API ni l'admin.
    """

    class Meta:
        verbose_name = "Acte du guichet"
        verbose_name_plural = "Journal d'audit du guichet"
        ordering = ['-id']

    ACTIONS = [
        ('depot', 'Dépôt enregistré'),
        ('depot_signale_vol', 'Dépôt d’une pièce signalée volée (litige)'),
        ('consultation_restitution', 'Code de retrait saisi'),
        ('identite_verifiee', 'Identité du propriétaire vérifiée'),
        ('decharge_signee', 'Décharge signée par le propriétaire'),
        ('restitution', 'Pièce restituée'),
        ('non_conforme', 'Pièce non conforme au dossier (dossier annulé)'),
        ('transfert', "Pièce transférée à l'administration"),
        ('inventaire', 'Inventaire du coffre'),
    ]

    action = models.CharField(max_length=30, choices=ACTIONS, verbose_name="Action")
    commissariat_id = models.IntegerField(null=True, blank=True, verbose_name="Poste")
    agent_id = models.IntegerField(null=True, blank=True, verbose_name="Agent")
    compte_id = models.IntegerField(null=True, blank=True, verbose_name="Compte (propriétaire)")
    dossier_id = models.IntegerField(null=True, blank=True, verbose_name="Dossier")
    depot_id = models.IntegerField(null=True, blank=True, verbose_name="Dépôt")
    details = models.JSONField(default=dict, blank=True, verbose_name="Détails")
    created_at = models.DateTimeField(verbose_name="Horodatage")
    empreinte_precedente = models.CharField(max_length=64, verbose_name="Empreinte de la ligne précédente")
    empreinte = models.CharField(max_length=64, unique=True, verbose_name="Empreinte")

    def __str__(self):
        return f"{self.get_action_display()} — {self.created_at:%d/%m/%Y %H:%M}"
