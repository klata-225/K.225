"""
Backend des tests de bout en bout : base SQLite neuve, un agent de poste, puis
le serveur de développement. Lancé par playwright.config.ts (webServer).

Variables : E2E_PORT (8765 par défaut), E2E_DB (fichier temporaire).
"""
import os
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / 'backend'
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)

base = Path(os.environ.get('E2E_DB') or Path(tempfile.gettempdir()) / 'klata_e2e.sqlite3')
if base.exists():
    base.unlink()

os.environ.update({
    'DJANGO_SETTINGS_MODULE': 'klata.settings',
    'DB_NAME': str(base),
    'DEBUG': 'True',
    'EXPOSE_OTP': 'True',
    'GENIUS_PAY_MODE': 'simulation',
    'PYTHONUTF8': '1',
    # Plusieurs personnes se connectent depuis la même adresse pendant le test
    'THROTTLE_OTP': '1000/minute',
    'THROTTLE_RECHERCHE': '1000/minute',
})

import django  # noqa: E402

django.setup()

from django.core.management import call_command  # noqa: E402

call_command('migrate', verbosity=0)

from commissariat.models import Agent, Commissariat  # noqa: E402
from compte.models import Compte  # noqa: E402

compte = Compte.objects.create_user(telephone='+2250700000099', type_compte='INVENTEUR', is_verified=True)
Agent.objects.create(
    compte=compte, matricule='E2E-001', nom='Agent de test',
    grade=Agent._meta.get_field('grade').choices[0][0],
    commissariat=Commissariat.objects.get(code='ABJ-12'),
)

# Membre de l'équipe KLATA (supervision)
Compte.objects.create_user(telephone='+2250700000098', type_compte='PERDANT', is_verified=True, is_staff=True,
                           first_name='Équipe', last_name='KLATA')

call_command('runserver', f"127.0.0.1:{os.environ.get('E2E_PORT', '8765')}", use_reloader=False)
