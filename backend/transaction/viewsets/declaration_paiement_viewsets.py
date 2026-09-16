from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from backend.transaction.models.paiement_declaration import PaiementDeclaration
from backend.transaction.serializers.paiement_declaration_sz import PaiementDeclarationSerializer


class PaiementDeclarationViewSet(viewsets.ModelViewSet):
    """
    Gère le paiement de 100 FCFA
    par l'inventeur pour ses déclarations.
    """
    serializer_class = PaiementDeclarationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return PaiementDeclaration.objects.none()
        if self.request.user.is_anonymous:
            return PaiementDeclaration.objects.none()
        return PaiementDeclaration.objects.filter(
            inventeur=self.request.user,
            active=True
        )

    def perform_create(self, serializer):
        declarations = self.request.data.get('declarations', [])
        paiement = serializer.save(
            inventeur=self.request.user,
            montant=100.00
        )
        if declarations:
            paiement.declarations.set(declarations)

    @action(detail=True, methods=['post'],
            permission_classes=[permissions.IsAuthenticated])
    def initier_paiement(self, request, pk=None):
        """
        Initie le paiement via Genius Pay.
        Retourne un lien de paiement.
        """
        paiement = self.get_object()

        if paiement.statut == 'paye':
            return Response(
                {'erreur': 'Ce paiement a déjà été effectué'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # TODO: Appeler l'API Genius Pay ici
        # lien = genius_pay.initier(paiement.montant, request.user.telephone)

        # Simulation en développement
        lien_paiement = f"https://geniuspay.ci/pay/{paiement.id}"
        reference = f"GP-{paiement.id}-2026"

        paiement.lien_paiement = lien_paiement
        paiement.reference_genius = reference
        paiement.save()

        return Response({
            'lien_paiement': lien_paiement,
            'reference': reference,
            'montant': paiement.montant,
            'message': 'Procédez au paiement via ce lien'
        }, status=status.HTTP_200_OK)