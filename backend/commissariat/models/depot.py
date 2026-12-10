from django.db import models

from base.chiffrement import ChampChiffre
from base.models.utils.standard_model import StandardModel
from base.utils import upload_photos_depot, valider_taille_image
from commissariat.models.agent import Agent
from commissariat.models.commissariat import Commissariat


class Depot(StandardModel):
    """
    Ligne du registre d'un poste : une pièce déposée par la personne qui l'a
    trouvée, gardée au poste puis remise à son propriétaire.
    """

    class Meta:
        verbose_name = "Dépôt"
        verbose_name_plural = "Registre des dépôts"
        ordering = ['-date_depot']

    STATUT_CHOICES = [
        ('en_garde', 'En garde au poste'),
        ('restituee', 'Restituée au propriétaire'),
        ('litige', "En litige (pièce non conforme ou remboursement forcé)"),
        ('transferee', "Transférée à l'administration (jamais retirée)"),
    ]
    ETAT_CHOICES = [
        ('bon', 'Bon état'),
        ('abime', 'Légèrement abîmée'),
        ('tres_abime', 'Très abîmée'),
    ]

    dossier = models.OneToOneField(
        'transaction.Transaction',
        on_delete=models.PROTECT,
        related_name='depot',
        verbose_name="Dossier",
    )
    commissariat = models.ForeignKey(
        Commissariat,
        on_delete=models.PROTECT,
        related_name='depots',
        verbose_name="Poste de garde",
    )
    statut = models.CharField(max_length=20, choices=STATUT_CHOICES, default='en_garde', verbose_name="Statut")

    # Dépôt
    agent_depot = models.ForeignKey(
        Agent, on_delete=models.PROTECT, related_name='depots_recus', verbose_name="Agent (dépôt)"
    )
    date_depot = models.DateTimeField(auto_now_add=True, verbose_name="Date du dépôt")
    etat_piece = models.CharField(max_length=20, choices=ETAT_CHOICES, verbose_name="État de la pièce")
    numero_piece_deposant = ChampChiffre(
        max_length=50, verbose_name="N° de la pièce d'identité du déposant"
    )

    # Restitution au guichet
    agent_restitution = models.ForeignKey(
        Agent, on_delete=models.PROTECT, null=True, blank=True,
        related_name='restitutions', verbose_name="Agent (restitution)",
    )
    numero_piece_proprietaire = ChampChiffre(
        max_length=50, blank=True, verbose_name="N° de la pièce d'identité présentée par le propriétaire"
    )
    jeton_decharge = models.CharField(max_length=64, blank=True, db_index=True, verbose_name="Jeton de décharge")
    jeton_expire_le = models.DateTimeField(null=True, blank=True, verbose_name="Expiration du jeton")
    decharge_signee_le = models.DateTimeField(null=True, blank=True, verbose_name="Décharge signée le")
    date_restitution = models.DateTimeField(null=True, blank=True, verbose_name="Date de restitution")
    rappel_retrait_envoye = models.BooleanField(default=False, verbose_name="Rappel de retrait envoyé")
    photo_depot = models.ImageField(
        upload_to=upload_photos_depot, blank=True, null=True, validators=[valider_taille_image],
        verbose_name="Photo de la pièce prise au dépôt",
    )

    def __str__(self):
        return f"Dépôt {self.dossier.code_depot} — {self.commissariat} — {self.get_statut_display()}"
