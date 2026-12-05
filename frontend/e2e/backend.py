"""
Backend des tests de bout en bout : base SQLite neuve, un agent de poste, puis
le serveur de développement. Lancé par playwright.config.ts (webServer).

Chaque exécution travaille dans son propre dossier temporaire (base, fichiers
envoyés, boîte SMS de test) : deux suites lancées en même temps ne se
détruisent plus leur base. playwright.config.ts choisit ce dossier (E2E_DIR) et
le supprime à la fin ; lancé seul, ce script en crée un et le supprime en sortant.

Variables : E2E_PORT (8765 par défaut), E2E_DIR (dossier de travail),
E2E_DB / E2E_MEDIA / E2E_SMS (par défaut dans E2E_DIR).

Boîte SMS de test : chaque SMS envoyé par le backend (connexion, code de
retrait…) est aussi écrit en clair, une ligne JSON par message, dans E2E_SMS.
Les journaux du backend masquent les codes ; les tests lisent donc cette boîte
pour obtenir un code qui n'est pas renvoyé par l'API (code de retrait).
"""
import atexit
import json
import os
import shutil
import sys
import tempfile
import threading
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / 'backend'
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)

PREFIXE = 'klata_e2e_'


def _processus_vivant(pid):
    try:
        pid = int(pid)
    except ValueError:
        return False
    if os.name == 'nt':
        import ctypes
        poignee = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not poignee:
            return False
        code = ctypes.c_ulong()
        ctypes.windll.kernel32.GetExitCodeProcess(poignee, ctypes.byref(code))
        ctypes.windll.kernel32.CloseHandle(poignee)
        return code.value == 259  # STILL_ACTIVE
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def _nettoyer_restes():
    """Dossiers d'exécutions précédentes interrompues (processus parent mort)."""
    for dossier in Path(tempfile.gettempdir()).glob(f'{PREFIXE}*'):
        pid = dossier.name[len(PREFIXE):].split('_')[0]
        if dossier.is_dir() and not _processus_vivant(pid) and time.time() - dossier.stat().st_mtime > 600:
            shutil.rmtree(dossier, ignore_errors=True)


_nettoyer_restes()

if os.environ.get('E2E_DIR'):
    dossier = Path(os.environ['E2E_DIR'])
    a_supprimer = False
else:
    dossier = Path(tempfile.gettempdir()) / f'{PREFIXE}{os.getpid()}_{int(time.time() * 1000):x}'
    a_supprimer = True
dossier.mkdir(parents=True, exist_ok=True)

base = Path(os.environ.get('E2E_DB') or dossier / 'base.sqlite3')
medias = Path(os.environ.get('E2E_MEDIA') or dossier / 'media')
boite_sms = Path(os.environ.get('E2E_SMS') or dossier / 'sms.jsonl')
for fichier in (base, boite_sms):
    if fichier.exists():
        fichier.unlink()
medias.mkdir(parents=True, exist_ok=True)

if a_supprimer:
    atexit.register(shutil.rmtree, dossier, True)

os.environ.update({
    'DJANGO_SETTINGS_MODULE': 'klata.settings',
    # Base SQLite jetable, même si le .env local choisit PostgreSQL
    'DB_ENGINE': 'sqlite',
    'DB_NAME': str(base),
    'DEBUG': 'True',
    'EXPOSE_OTP': 'True',
    'PAIEMENT_MODE': 'simulation',
    'SMS_BACKEND': 'console',
    'PYTHONUTF8': '1',
    # Plusieurs personnes se connectent depuis la même adresse pendant le test
    'THROTTLE_OTP': '1000/minute',
    'THROTTLE_RECHERCHE': '1000/minute',
    'THROTTLE_DECLARATION_ANONYME': '1000/hour',
})

import django  # noqa: E402

django.setup()

from django.conf import settings  # noqa: E402

# Fichiers envoyés pendant le test : dans le dossier de l'exécution, pas dans backend/media
settings.MEDIA_ROOT = medias

# Boîte SMS de test : le vrai envoi (console, codes masqués) a lieu, puis le
# message est noté en clair pour les tests. Les modules qui ont importé
# envoyer_sms par son nom reçoivent la même enveloppe.
import base.sms as sms  # noqa: E402

_envoyer_original = sms.envoyer_sms
_verrou_sms = threading.Lock()


def envoyer_sms_note(telephone, message):
    _envoyer_original(telephone, message)
    with _verrou_sms, boite_sms.open('a', encoding='utf-8') as boite:
        boite.write(json.dumps({'telephone': telephone, 'message': message, 'date': time.time()}, ensure_ascii=False) + '\n')


sms.envoyer_sms = envoyer_sms_note
for nom_module in ('compte.viewsets.otp_viewset', 'notification.services'):
    module = __import__(nom_module, fromlist=['envoyer_sms'])
    if getattr(module, 'envoyer_sms', None) is _envoyer_original:
        module.envoyer_sms = envoyer_sms_note

from django.core.management import call_command  # noqa: E402

call_command('migrate', verbosity=0)

from commissariat.models import Agent, Commissariat  # noqa: E402
from compte.models import Compte  # noqa: E402

compte = Compte.objects.create_user(telephone='+2250700000099', is_verified=True)
Agent.objects.create(
    compte=compte, matricule='E2E-001', nom='Agent de test',
    grade=Agent._meta.get_field('grade').choices[0][0],
    commissariat=Commissariat.objects.get(code='ABJ-12'),
)

# Membre de l'équipe KLATA (supervision)
Compte.objects.create_user(telephone='+2250700000098', is_verified=True, is_staff=True,
                           first_name='Équipe', last_name='KLATA')

# Jour férié : le prochain jour de semaine après aujourd'hui. Il ne doit pas être
# proposé pour le dépôt (parcours.spec.ts calcule la même date). La date limite de
# dépôt ne le compte pas, il reste donc toujours un jour possible.
from datetime import timedelta  # noqa: E402

from django.utils import timezone  # noqa: E402

from localisation.models import JourFerie  # noqa: E402

ferie = timezone.localdate() + timedelta(days=1)
while ferie.weekday() >= 5:
    ferie += timedelta(days=1)
JourFerie.objects.get_or_create(date=ferie, defaults={'libelle': 'Jour férié de test'})

print(f"Backend e2e : base {base}, fichiers {medias}, boîte SMS {boite_sms}", flush=True)
call_command('runserver', f"127.0.0.1:{os.environ.get('E2E_PORT', '8765')}", use_reloader=False)
