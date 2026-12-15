from django.db import migrations, models


class Migration(migrations.Migration):
    """
    Connexion des agents par matricule et mot de passe. Les agents existants
    n'ont pas de mot de passe : l'administration doit leur en donner un
    provisoire avant qu'ils puissent se connecter.
    """

    dependencies = [
        ("commissariat", "0009_inventaire_journal_vol"),
    ]

    operations = [
        migrations.AddField(
            model_name="agent",
            name="mot_de_passe_provisoire",
            field=models.BooleanField(
                default=True,
                help_text="L'agent doit le changer à sa prochaine connexion avant d'accéder au guichet.",
                verbose_name="Mot de passe provisoire",
            ),
        ),
        migrations.AddField(
            model_name="agent",
            name="echecs_connexion",
            field=models.PositiveSmallIntegerField(default=0, verbose_name="Essais faux consécutifs"),
        ),
        migrations.AddField(
            model_name="agent",
            name="bloque_jusqu_au",
            field=models.DateTimeField(blank=True, null=True, verbose_name="Connexion bloquée jusqu'au"),
        ),
    ]
