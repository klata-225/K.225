import os
import django

def bootstrap():
    """
    Initialise l'environnement Django si nécessaire en dehors du test runner standard.
    (Équivalent du bootstrap.php en PHP)
    """
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'klata.settings')
    django.setup()

if __name__ == '__main__':
    bootstrap()
