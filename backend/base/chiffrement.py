"""
Protection des données sensibles (loi ivoirienne n° 2013-450, contrôle ARTCI).

- Les numéros de pièce d'identité sont chiffrés en base (Fernet : AES-128-CBC
  et HMAC-SHA256). Une fuite de la base ne révèle pas les numéros.
- Le rapprochement se fait sur une empreinte à clé (HMAC-SHA256) du numéro
  normalisé : deux numéros identiques donnent la même empreinte, mais
  l'empreinte ne permet pas de retrouver le numéro sans la clé.

Clés : CHIFFREMENT_CLES (clés Fernet séparées par des virgules, la première
chiffre, toutes déchiffrent : rotation sans perte). En développement et en
test, une clé est dérivée de SECRET_KEY.

Empreintes : EMPREINTE_CLE, séparée des clés de chiffrement, pour qu'une
rotation de CHIFFREMENT_CLES ne change pas les empreintes déjà stockées.
Sans EMPREINTE_CLE, la clé est dérivée de la première clé de chiffrement
(comportement d'origine). Les deux dérivations sont identiques : sur une base
existante, donner à EMPREINTE_CLE la première clé actuelle de CHIFFREMENT_CLES
garde toutes les empreintes ; une autre valeur oblige à les recalculer.
"""
import base64
import hashlib
import hmac
import logging

from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from django.conf import settings
from django.db import models

logger = logging.getLogger('klata.chiffrement')

PREFIXE = 'enc1:'


def _cles():
    brutes = [c.strip() for c in settings.CHIFFREMENT_CLES.split(',') if c.strip()]
    if not brutes:
        derivee = base64.urlsafe_b64encode(hashlib.sha256(f'klata-chiffrement:{settings.SECRET_KEY}'.encode()).digest())
        brutes = [derivee.decode()]
    return brutes


def _fernet():
    return MultiFernet([Fernet(cle.encode()) for cle in _cles()])


def _cle_empreinte():
    secret = settings.EMPREINTE_CLE.strip() or _cles()[0]
    return hashlib.sha256(f'klata-empreinte:{secret}'.encode()).digest()


def chiffrer(texte):
    if texte in (None, ''):
        return texte
    texte = str(texte)
    if texte.startswith(PREFIXE):
        return texte
    return PREFIXE + _fernet().encrypt(texte.encode()).decode()


def dechiffrer(valeur):
    """Valeur chiffrée -> texte. Une valeur ancienne, restée en clair, est rendue telle quelle."""
    if not valeur or not str(valeur).startswith(PREFIXE):
        return valeur
    try:
        return _fernet().decrypt(valeur[len(PREFIXE):].encode()).decode()
    except InvalidToken:
        logger.error("Valeur chiffrée illisible (clé manquante ou changée).")
        return ''


def empreinte(texte):
    """Empreinte à clé, stable, pour comparer des valeurs sans les stocker en clair."""
    if not texte:
        return ''
    return hmac.new(_cle_empreinte(), texte.encode(), hashlib.sha256).hexdigest()


class ChampChiffre(models.TextField):
    """Texte chiffré en base, lu en clair par l'application. Pas de recherche possible sur ce champ."""

    def from_db_value(self, value, expression, connection):
        return dechiffrer(value)

    def to_python(self, value):
        return dechiffrer(value) if isinstance(value, str) else value

    def get_prep_value(self, value):
        return chiffrer(super().get_prep_value(value))
