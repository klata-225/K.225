# Passage de Genius Pay à Jèko : renommage des références (données conservées)
# et suivi de chaque demande chez Jèko.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('transaction', '0012_reversement_police'),
    ]

    operations = [
        migrations.RenameField(
            model_name='lot',
            old_name='reference_genius',
            new_name='reference_paiement',
        ),
        migrations.RenameField(
            model_name='paiementdeclaration',
            old_name='reference_genius',
            new_name='reference_paiement',
        ),
        migrations.RenameField(
            model_name='transaction',
            old_name='reference_genius',
            new_name='reference_paiement',
        ),
        migrations.AlterField(
            model_name='paiementdeclaration',
            name='reference_paiement',
            field=models.CharField(blank=True, max_length=100, null=True, unique=True, verbose_name='Référence de paiement'),
        ),
        migrations.AlterField(
            model_name='transaction',
            name='reference_paiement',
            field=models.CharField(blank=True, max_length=100, null=True, unique=True, verbose_name='Référence de paiement'),
        ),
        migrations.AddField(
            model_name='referencepaiement',
            name='identifiant_prestataire',
            field=models.CharField(blank=True, db_index=True, max_length=100, verbose_name='Identifiant chez Jèko'),
        ),
        migrations.AddField(
            model_name='referencepaiement',
            name='moyen',
            field=models.CharField(blank=True, max_length=10, verbose_name='Moyen de paiement'),
        ),
    ]
