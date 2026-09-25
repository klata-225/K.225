from rest_framework.throttling import SimpleRateThrottle


class LecturePubliqueThrottle(SimpleRateThrottle):
    """
    Données de référence publiques et peu coûteuses (postes, types de document,
    témoignages) : limite large et séparée. De nombreux abonnés mobiles partagent
    la même adresse IP (NAT de l'opérateur) : la limite anonyme générale
    bloquerait ces écrans pour tout le monde.
    """
    scope = 'lecture_publique'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}
