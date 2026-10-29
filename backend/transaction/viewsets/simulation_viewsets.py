"""
Statut d'un paiement vu par le payeur :
- VerificationPaiementView : à son retour sur le site, statut réel relu chez Jèko ;
- SimulationPaiementView : développement local uniquement. Sans vraie page de
  paiement, cette route joue le rôle du prestataire et confirme (ou fait
  échouer) un paiement, exactement comme le webhook. Elle n'existe qu'en mode
  simulation avec DEBUG=True.
"""
from django.conf import settings
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from base.exceptions import erreur
from transaction.paiement import ErreurPaiement, reference_du_payeur, verifier_paiement
from transaction.services import ErreurMetier, traiter_notification_paiement


class VerificationSerializer(serializers.Serializer):
    reference = serializers.CharField(max_length=100)


class SimulationSerializer(serializers.Serializer):
    reference = serializers.CharField(max_length=100)
    succes = serializers.BooleanField(default=True)


def simulation_active():
    return settings.PAIEMENT_MODE == 'simulation' and settings.DEBUG


class SimulationPaiementView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(request_body=SimulationSerializer)
    def post(self, request):
        if not simulation_active():
            return erreur("Ressource introuvable.", status.HTTP_404_NOT_FOUND)
        serializer = SimulationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Seul le payeur peut simuler son propre paiement
        ref = reference_du_payeur(request.user, serializer.validated_data['reference'])
        if ref is None:
            return erreur("Référence introuvable.", status.HTTP_404_NOT_FOUND)
        try:
            _, message = traiter_notification_paiement(ref.reference, serializer.validated_data['succes'], ref.montant)
        except ErreurMetier as exc:
            return erreur(str(exc))
        return Response({'message': message})


class VerificationPaiementView(APIView):
    """
    Au retour du payeur sur le site : statut réel de son paiement, relu chez Jèko
    (en_attente, reussi, echoue ou doublon). Le retour sur la page de succès ne
    prouve rien : seul ce statut compte.
    """
    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(request_body=VerificationSerializer)
    def post(self, request):
        serializer = VerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ref = reference_du_payeur(request.user, serializer.validated_data['reference'])
        if ref is None:
            return erreur("Référence introuvable.", status.HTTP_404_NOT_FOUND)
        try:
            statut = verifier_paiement(ref)
        except ErreurPaiement as exc:
            return erreur(str(exc), status.HTTP_503_SERVICE_UNAVAILABLE)
        except ErreurMetier:
            # Montant différent : signalé dans les journaux, à traiter par l'équipe
            return erreur("Ce paiement présente une anomalie. L'équipe KLATA va le vérifier.")
        return Response({'reference': ref.reference, 'statut': statut})
