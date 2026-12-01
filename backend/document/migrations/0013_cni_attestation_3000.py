from django.db import migrations


# Nouvelle grille (novembre 2026) : la CNI et l'attestation d'identité passent de 5 000 à 3 000 FCFA.
# 3 000 = 2 500 à l'inventeur + 300 à la police + 200 à KLATA.
# Les dossiers déjà créés gardent leurs montants : ils sont copiés sur chaque transaction.
TYPES = ('CNI', 'ATTESTATION')
NOUVEAU = {'montant_recompense': 3000, 'commission_klata': 200, 'part_police': 300}
ANCIEN = {'montant_recompense': 5000, 'commission_klata': 450, 'part_police': 550}


def appliquer(apps, schema_editor):
    apps.get_model('document', 'TypeDocument').objects.filter(nom__in=TYPES).update(**NOUVEAU)


def revenir(apps, schema_editor):
    apps.get_model('document', 'TypeDocument').objects.filter(nom__in=TYPES).update(**ANCIEN)


class Migration(migrations.Migration):

    dependencies = [
        ('document', '0012_pays_delivrance_et_naissance'),
    ]

    operations = [
        migrations.RunPython(appliquer, revenir),
    ]
