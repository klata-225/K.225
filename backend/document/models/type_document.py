from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from base.models.utils.standard_model import StandardModel


class TypeDocument(StandardModel):

    class Meta:
        verbose_name = "Type de document"
        verbose_name_plural = "Types de documents"
        ordering = ['nom']

    NOM_CHOICES = [
        ('CNI', "Carte Nationale d'Identité"),
        ('PASSEPORT', 'Passeport'),
        ('PERMIS', 'Permis de conduire'),
        ('CARTE_BANCAIRE', 'Carte bancaire'),
        ('ATTESTATION', "Attestation d'identité"),
        ('CARTE_GRISE', 'Carte grise'),
    ]

    nom = models.CharField(
        max_length=20,
        choices=NOM_CHOICES,
        unique=True,
        verbose_name="Nom du type de document"
    )
    # Identifiant utilisé par le frontend (cni, passport, license, bank-card, attestation, carte-grise)
    slug = models.SlugField(
        max_length=30,
        unique=True,
        verbose_name="Identifiant frontend"
    )
    description = models.TextField(blank=True, verbose_name="Description du type de document")

    # Grille tarifaire
    montant_recompense = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        verbose_name="Montant total de la récompense"
    )
    commission_klata = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        verbose_name="Commission KLATA"
    )

    # Part du commissariat qui garde la pièce puis la restitue
    part_police = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        verbose_name="Part de la police"
    )

    # Prix de la pièce quand elle fait partie d'un pack (pièces trouvées par une même
    # personne) : le pack coûte la somme de ces prix, plafonnée à PACK_PLAFOND.
    # 0 : la pièce compte à son tarif unitaire.
    prix_pack = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        verbose_name="Prix en pack"
    )

    # Types dont le numéro est obligatoire pour déclarer (seul moyen fiable de rapprocher
    # les pièces), avec le message renvoyé quand il manque
    NUMERO_OBLIGATOIRE = {
        'CARTE_GRISE': "Indiquez le numéro d'immatriculation inscrit sur la carte grise.",
    }

    @property
    def message_numero_obligatoire(self):
        """Message d'erreur si ce type exige un numéro, sinon None."""
        return self.NUMERO_OBLIGATOIRE.get(self.nom)

    @property
    def montant_inventeur(self):
        """Montant que l'inventeur recevra : la récompense moins les parts de KLATA et de la police."""
        return self.montant_recompense - self.commission_klata - self.part_police

    @property
    def part_klata_brute(self):
        """Ce que KLATA encaisse avant de reverser sa part à la police."""
        return self.commission_klata + self.part_police

    def clean(self):
        if self.commission_klata + self.part_police > self.montant_recompense:
            raise ValidationError("La commission et la part de la police ne peuvent pas dépasser la récompense.")
        if self.prix_pack > self.montant_recompense:
            raise ValidationError("Le prix en pack ne peut pas dépasser le tarif unitaire.")

    def __str__(self):
        return self.get_nom_display()
