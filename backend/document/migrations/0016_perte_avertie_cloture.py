from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('document', '0015_merge'),
    ]

    operations = [
        migrations.AddField(
            model_name='declarationperte',
            name='avertie_cloture_le',
            field=models.DateTimeField(blank=True, null=True, verbose_name='Avertie de la clôture le'),
        ),
    ]
