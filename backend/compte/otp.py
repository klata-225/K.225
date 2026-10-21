"""
Codes de connexion par SMS.

Protections :
- un code valable OTP_VALIDITE_MINUTES, OTP_TENTATIVES_MAX essais ;
- OTP_DELAI_RENVOI_SECONDES entre deux envois pour un même numéro ;
- OTP_ENVOIS_MAX_24H codes par numéro sur 24 h ;
- OTP_ECHECS_MAX_24H essais faux par numéro sur 24 h, puis blocage ;
- SMS_OTP_MAX_PAR_HEURE codes envoyés au total par heure (protection du budget SMS).
Ces compteurs sont en base : ils valent pour tous les processus du serveur.

Chaque code a un usage ('connexion', 'retrait') : un code de retrait ne
connecte pas, un code de connexion n'autorise pas de retrait. Les limites
par numéro valent pour chaque usage ; le plafond global les compte tous.
"""
import hashlib
import hmac
import logging
from datetime import timedelta

from django.conf import settings
from django.db.models import Sum
from django.utils import timezone
import django.db.transaction as transaction

from base.utils import generer_code_numerique
from compte.models.code_otp import CodeOTP

logger = logging.getLogger('klata.compte')


class ErreurOTP(Exception):
    def __init__(self, message, statut_http=429):
        super().__init__(message)
        self.statut_http = statut_http


def empreinte(code):
    return hmac.new(settings.SECRET_KEY.encode(), str(code).encode(), hashlib.sha256).hexdigest()


def _echecs_24h(telephone, maintenant, usage='connexion'):
    return CodeOTP.objects.filter(
        telephone=telephone, usage=usage, created_at__gte=maintenant - timedelta(hours=24)
    ).aggregate(total=Sum('tentatives'))['total'] or 0


def demander_code(telephone, usage='connexion'):
    """Crée un nouveau code pour ce numéro et cet usage, et le renvoie (à envoyer par SMS)."""
    maintenant = timezone.now()
    with transaction.atomic():
        recents = CodeOTP.objects.select_for_update().filter(
            telephone=telephone, usage=usage, created_at__gte=maintenant - timedelta(hours=24)
        )
        dernier = recents.first()
        if dernier and maintenant < dernier.created_at + timedelta(seconds=settings.OTP_DELAI_RENVOI_SECONDES):
            raise ErreurOTP("Veuillez patienter avant de redemander un code.")
        if recents.count() >= settings.OTP_ENVOIS_MAX_24H:
            raise ErreurOTP("Trop de codes demandés pour ce numéro. Réessayez demain.")
        if _echecs_24h(telephone, maintenant, usage) >= settings.OTP_ECHECS_MAX_24H:
            raise ErreurOTP("Ce numéro est temporairement bloqué après trop d'essais. Réessayez demain.")
        if CodeOTP.objects.filter(created_at__gte=maintenant - timedelta(hours=1)).count() >= settings.SMS_OTP_MAX_PAR_HEURE:
            logger.error("Plafond global de SMS OTP atteint (%s/h).", settings.SMS_OTP_MAX_PAR_HEURE)
            raise ErreurOTP("Service momentanément saturé. Réessayez dans quelques minutes.", 503)

        recents.filter(utilise=False).update(utilise=True)
        code = generer_code_numerique(settings.OTP_LONGUEUR)
        CodeOTP.objects.create(
            telephone=telephone,
            usage=usage,
            code_hash=empreinte(code),
            expire_le=maintenant + timedelta(minutes=settings.OTP_VALIDITE_MINUTES),
        )
    return code


def verifier_code(telephone, code, usage='connexion'):
    """
    Renvoie le CodeOTP validé, ou None. Chaque échec est compté pour le
    numéro ; au-delà des limites, même le bon code est refusé.
    """
    maintenant = timezone.now()
    with transaction.atomic():
        actif = CodeOTP.objects.select_for_update().filter(
            telephone=telephone, usage=usage, utilise=False, expire_le__gt=maintenant
        ).first()
        if actif is None:
            return None
        if actif.tentatives >= settings.OTP_TENTATIVES_MAX or _echecs_24h(telephone, maintenant, usage) >= settings.OTP_ECHECS_MAX_24H:
            actif.utilise = True
            actif.save(update_fields=['utilise'])
            return None
        if hmac.compare_digest(actif.code_hash, empreinte(code)):
            actif.utilise = True
            actif.save(update_fields=['utilise'])
            return actif
        actif.tentatives += 1
        if actif.tentatives >= settings.OTP_TENTATIVES_MAX:
            actif.utilise = True
        actif.save(update_fields=['tentatives', 'utilise'])
    return None
