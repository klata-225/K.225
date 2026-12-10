from django.db import migrations, models

HORAIRES_SEMAINE = '08h00 – 17h00'


def horaires_bureau(apps, schema_editor):
    """Dépôts et retraits aux horaires de bureau en semaine.

    Le poste est ouvert 24h/24 pour les urgences (100), mais un dépôt KLATA
    demande un agent formé : le week-end reste fermé tant qu'aucun agent
    n'y est confirmé (à ouvrir poste par poste dans l'admin).
    Remplace aussi les horaires de démonstration de la migration 0002.
    """
    Commissariat = apps.get_model('commissariat', 'Commissariat')
    Commissariat.objects.update(
        horaires_semaine=HORAIRES_SEMAINE, horaires_weekend='', ouvert_weekend=False,
    )


class Migration(migrations.Migration):

    dependencies = [
        ('commissariat', '0011_non_conforme'),
    ]

    operations = [
        migrations.AlterField(
            model_name='commissariat',
            name='horaires_semaine',
            field=models.CharField(
                blank=True, default=HORAIRES_SEMAINE, max_length=100, verbose_name='Horaires en semaine',
            ),
        ),
        migrations.RunPython(horaires_bureau, migrations.RunPython.noop),
    ]
