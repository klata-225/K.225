import django.db.models.deletion
from django.db import migrations, models


def rattacher_a_abidjan(apps, schema_editor):
    """Les postes existants sont tous à Abidjan."""
    Commissariat = apps.get_model('commissariat', 'Commissariat')
    Ville = apps.get_model('localisation', 'Ville')
    abidjan = Ville.objects.get(nom='Abidjan')
    Commissariat.objects.filter(ville__isnull=True).update(ville=abidjan)


class Migration(migrations.Migration):

    dependencies = [
        ('commissariat', '0002_postes_partenaires'),
        ('localisation', '0002_villes_et_communes'),
    ]

    operations = [
        migrations.RenameField(model_name='commissariat', old_name='commune', new_name='quartier'),
        migrations.AlterField(
            model_name='commissariat',
            name='quartier',
            field=models.CharField(blank=True, max_length=150, verbose_name='Quartier'),
        ),
        migrations.AlterField(
            model_name='commissariat',
            name='adresse',
            field=models.CharField(blank=True, max_length=255, verbose_name='Adresse ou repère'),
        ),
        migrations.AlterField(
            model_name='commissariat',
            name='telephone',
            field=models.CharField(blank=True, max_length=60, verbose_name='Téléphone'),
        ),
        migrations.AlterField(
            model_name='commissariat',
            name='code',
            field=models.CharField(max_length=20, unique=True, verbose_name='Code (ex. ABJ-01)'),
        ),
        migrations.AlterField(
            model_name='commissariat',
            name='ouvert',
            field=models.BooleanField(default=True, verbose_name='Accepte les dépôts'),
        ),
        migrations.AddField(
            model_name='commissariat',
            name='numero_arrondissement',
            field=models.PositiveSmallIntegerField(blank=True, null=True, verbose_name="N° d'arrondissement"),
        ),
        migrations.AddField(
            model_name='commissariat',
            name='latitude',
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True, verbose_name='Latitude'),
        ),
        migrations.AddField(
            model_name='commissariat',
            name='longitude',
            field=models.DecimalField(blank=True, decimal_places=6, max_digits=9, null=True, verbose_name='Longitude'),
        ),
        migrations.AddField(
            model_name='commissariat',
            name='source_position',
            field=models.CharField(blank=True, max_length=120, verbose_name='Source de la position (ex. OSM node/123)'),
        ),
        migrations.AddField(
            model_name='commissariat',
            name='commune',
            field=models.ForeignKey(
                blank=True, null=True, on_delete=django.db.models.deletion.PROTECT,
                related_name='commissariats', to='localisation.commune', verbose_name='Commune',
            ),
        ),
        migrations.AddField(
            model_name='commissariat',
            name='ville',
            field=models.ForeignKey(
                null=True, on_delete=django.db.models.deletion.PROTECT,
                related_name='commissariats', to='localisation.ville', verbose_name='Ville',
            ),
        ),
        migrations.RunPython(rattacher_a_abidjan, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='commissariat',
            name='ville',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name='commissariats', to='localisation.ville', verbose_name='Ville',
            ),
        ),
        migrations.AlterModelOptions(
            name='commissariat',
            options={
                'ordering': ['ville', 'numero_arrondissement', 'nom'],
                'verbose_name': 'Commissariat', 'verbose_name_plural': 'Commissariats',
            },
        ),
    ]
