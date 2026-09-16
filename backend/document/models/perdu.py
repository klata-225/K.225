from django.conf import settings
from django.db import models
from backend.base.models.utils.standard_model import StandardModel
from backend.document.models.type_document import TypeDocument


class DeclarationPerte(StandardModel):

  class Meta:
    verbose_name = 'Déclaration de perte'
    verbose_name_plural = 'Déclarations de perte'

  class StatutChoices(models.TextChoices):
    EN_RECHERCHE = 'en_recherche', 'En recherche de correspondance'
    MATCH_TROUVE = 'match_trouve', 'Correspondance trouvée'
    EN_VERIFICATION = 'en_verification', 'Les deux parties vérifient'
    CONFIRME = 'confirme', 'Double confirmation effectuée'
    CLOTURE = 'cloture', 'Clôturé'

  class TypeChoices(models.TextChoices):
    OCR = 'OCR', 'Par Photo'
    RSP = 'Remplir Sans Photo', 'Remplir Sans Photo'

  # Nouvelle énumération pour la catégorie de permis
  class CategoriePermis(models.TextChoices):
    A = 'A', 'Permis A'
    B = 'B', 'Permis B'
    C = 'C', 'Permis C'
    D = 'D', 'Permis D'
    E = 'E', 'Permis E'

  # Le perdant s'inscrit APRES avoir trouvé une correspondance
  perdant = models.ForeignKey(
      settings.AUTH_USER_MODEL,
      on_delete=models.SET_NULL,
      null=True,
      blank=True,
      verbose_name='Perdant',
      related_name='declarations_perte',
  )
  type_document = models.ForeignKey(
      TypeDocument,
      on_delete=models.PROTECT,
      verbose_name='Type de document perdu',
      related_name='declarations_perte',
  )
  type_declaration = models.CharField(
      max_length=3,
      choices=TypeChoices.choices,
      default=TypeChoices.OCR,
      verbose_name='Type de déclaration',
  )
  # Champ de catégorie de permis optionnel si le document est un permis
  categorie_permis = models.CharField(
      max_length=2,
      choices=CategoriePermis.choices,
      blank=True,
      null=True,
      verbose_name='Catégorie de permis',
  )
  piece_identite_recto = models.ImageField(
      upload_to='pieces_identite/',
      blank=True,
      null=True,
      verbose_name="Pièce d'identité recto",
  )
  piece_identite_verso = models.ImageField(
      upload_to='pieces_identite/',
      blank=True,
      null=True,
      verbose_name="Pièce d'identité verso",
  )
  nom_proprietaire = models.CharField(
      max_length=200, verbose_name='Nom complet du propriétaire'
  )
  numero_document = models.CharField(
      max_length=100, blank=True, verbose_name='Numéro du document'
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

  def __str__(self):
    return (
        f'{self.type_document} perdu par {self.nom_proprietaire} le'
        f' {self.date_perte}'
    )
