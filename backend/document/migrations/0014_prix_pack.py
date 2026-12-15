import django.core.validators
from django.db import migrations, models


# Prix de chaque pièce dans un pack (décembre 2026). Le pack coûte la somme de ces
# prix, plafonnée à PACK_PLAFOND (15 000 FCFA), réparti 80 % inventeur / 10 % police / 10 % KLATA.
PRIX_PACK = {
    'CNI': 2500,
    'ATTESTATION': 2500,
    'PERMIS': 5500,
    'CARTE_GRISE': 5500,
    'PASSEPORT': 8000,
    'CARTE_BANCAIRE': 8000,
}


def remplir(apps, schema_editor):
    TypeDocument = apps.get_model('document', 'TypeDocument')
    for nom, prix in PRIX_PACK.items():
        TypeDocument.objects.filter(nom=nom).update(prix_pack=prix)


class Migration(migrations.Migration):

    dependencies = [
        ('document', '0013_cni_attestation_3000'),
    ]

    operations = [
        migrations.AddField(
            model_name='typedocument',
            name='prix_pack',
            field=models.DecimalField(
                decimal_places=2, default=0, max_digits=10,
                validators=[django.core.validators.MinValueValidator(0)], verbose_name='Prix en pack',
            ),
        ),
        # Retour arrière : le champ disparaît avec ses valeurs
        migrations.RunPython(remplir, migrations.RunPython.noop),
    ]
