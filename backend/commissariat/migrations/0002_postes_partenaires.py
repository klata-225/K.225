from django.db import migrations

# Postes partenaires du frontend (frontend/src/components/commissariat/stations.ts)
POSTES = [
    {
        'code': 'POL-01', 'nom': '1er Arrondissement', 'commune': 'Plateau',
        'adresse': 'Avenue Delafosse, à côté du Trésor public', 'telephone': '+225 27 20 21 21 00',
        'horaires_semaine': '07h30 – 17h30', 'horaires_weekend': '08h00 – 12h00',
        'ouvert': True, 'ouvert_weekend': True,
    },
    {
        'code': 'POL-12', 'nom': '12ème Arrondissement', 'commune': 'Cocody (Deux Plateaux)',
        'adresse': 'Boulevard Latrille, face au Sococé', 'telephone': '+225 27 22 41 33 11',
        'horaires_semaine': '07h30 – 17h30', 'horaires_weekend': 'Fermé (urgences : 111)',
        'ouvert': True, 'ouvert_weekend': False,
    },
    {
        'code': 'POL-02', 'nom': '2ème Arrondissement', 'commune': 'Treichville',
        'adresse': 'Rue 12, près de la clinique Hôtel-Dieu', 'telephone': '+225 27 21 24 18 18',
        'horaires_semaine': '07h30 – 17h30', 'horaires_weekend': '08h00 – 12h00',
        'ouvert': True, 'ouvert_weekend': True,
    },
    {
        'code': 'POL-16', 'nom': '16ème Arrondissement', 'commune': 'Yopougon',
        'adresse': 'Secteur Selmer, près de la mairie annexe', 'telephone': '+225 27 23 45 60 99',
        'horaires_semaine': '07h30 – 17h30', 'horaires_weekend': 'Fermé',
        'ouvert': False, 'ouvert_weekend': False,
    },
    {
        'code': 'POL-04', 'nom': '4ème Arrondissement', 'commune': 'Zone 4, Marcory',
        'adresse': 'Rue Pierre et Marie Curie', 'telephone': '+225 27 21 25 32 32',
        'horaires_semaine': '07h30 – 18h00', 'horaires_weekend': '09h00 – 13h00',
        'ouvert': True, 'ouvert_weekend': True,
    },
    {
        'code': 'POL-03', 'nom': '3ème Arrondissement', 'commune': 'Adjamé',
        'adresse': "Près de la mairie d'Adjamé et de la gare routière", 'telephone': '+225 27 20 37 12 14',
        'horaires_semaine': '07h30 – 17h30', 'horaires_weekend': '08h00 – 12h00',
        'ouvert': True, 'ouvert_weekend': True,
    },
]


def creer_postes(apps, schema_editor):
    Commissariat = apps.get_model('commissariat', 'Commissariat')
    for poste in POSTES:
        Commissariat.objects.get_or_create(code=poste['code'], defaults=poste)


class Migration(migrations.Migration):

    dependencies = [
        ('commissariat', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(creer_postes, migrations.RunPython.noop),
    ]
