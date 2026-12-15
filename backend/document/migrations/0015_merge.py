from django.db import migrations


# Réunit deux migrations créées en parallèle après 0013 : le prix en pack des types
# de document et la date de naissance / relance des frais des pièces trouvées.
# Elles touchent des tables différentes : aucune opération à faire ici.
class Migration(migrations.Migration):

    dependencies = [
        ('document', '0014_decouverte_naissance_relance'),
        ('document', '0014_prix_pack'),
    ]

    operations = []
