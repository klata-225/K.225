from django.db import models


class FichierStocke(models.Model):
    """
    Fichier envoyé (pièce d'identité, photo) gardé dans la base de données, quand
    STOCKAGE_FICHIERS=base : hébergements sans disque durable (Vercel). Servi
    uniquement par lien signé, comme sur disque (base/fichiers.py).
    """

    class Meta:
        verbose_name = "Fichier stocké"
        verbose_name_plural = "Fichiers stockés"

    nom = models.CharField(max_length=255, unique=True, verbose_name="Nom dans le stockage")
    contenu = models.BinaryField(verbose_name="Contenu")
    taille = models.PositiveIntegerField(default=0, verbose_name="Taille (octets)")
    cree_le = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")

    def __str__(self):
        return self.nom
