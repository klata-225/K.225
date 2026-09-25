"""
Développement local uniquement : sans vraie page Genius Pay, cette route joue
le rôle du prestataire et confirme (ou fait échouer) un paiement, exactement
comme le webhook. Elle n'existe qu'en mode simulation avec DEBUG=True.
"""
from django.conf import settings
from django.db.models import Q
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from base.exceptions import erreur
from transaction.models import ReferencePaiement
from transaction.services import ErreurMetier, traiter_notification_paiement


class SimulationSerializer(serializers.Serializer):
    reference = serializers.CharField(max_length=100)
    succes = serializers.BooleanField(default=True)


def simulation_active():
    return settings.GENIUS_PAY_MODE == 'simulation' and settings.DEBUG


class SimulationPaiementView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(request_body=SimulationSerializer)
    def post(self, request):
        if not simulation_active():
            return erreur("Ressource introuvable.", status.HTTP_404_NOT_FOUND)
        serializer = SimulationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Seul le payeur peut simuler son propre paiement
        ref = ReferencePaiement.objects.filter(
            Q(dossier__perdant=request.user) | Q(lot__perdant=request.user)
            | Q(paiement_declaration__inventeur=request.user),
            reference=serializer.validated_data['reference'],
        ).first()
        if ref is None:
            return erreur("Référence introuvable.", status.HTTP_404_NOT_FOUND)
        try:
            _, message = traiter_notification_paiement(ref.reference, serializer.validated_data['succes'], ref.montant)
        except ErreurMetier as exc:
            return erreur(str(exc))
        return Response({'message': message})
