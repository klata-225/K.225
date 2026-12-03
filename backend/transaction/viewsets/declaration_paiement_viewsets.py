from decimal import Decimal

from django.conf import settings
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from transaction import services
from transaction.paiement import ErreurPaiement, initier_paiement, moyen_choisi, nouvelle_reference
from transaction.models.paiement_declaration import PaiementDeclaration
from transaction.serializers.paiement_declaration_serializer import PaiementDeclarationSerializer


class PaiementDeclarationViewSet(mixins.CreateModelMixin,
                                 mixins.ListModelMixin,
                                 mixins.RetrieveModelMixin,
                                 viewsets.GenericViewSet):
    """
    Frais d'annonce payés par l'inventeur pour un groupe de déclarations.
    Pas de modification ni de suppression par l'API.
    """
    serializer_class = PaiementDeclarationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return PaiementDeclaration.objects.none()
        return PaiementDeclaration.objects.filter(
            inventeur=self.request.user,
            active=True
        ).prefetch_related('declarations')

    def create(self, request, *args, **kwargs):
        # Nouvel essai après un paiement abandonné ou refusé par le prestataire :
        # le paiement en attente des mêmes annonces est repris au lieu d'être refusé
        en_cours = self._paiement_en_attente(request.data.get('declarations'))
        if en_cours is not None:
            return Response(self.get_serializer(en_cours).data, status=status.HTTP_200_OK)
        return super().create(request, *args, **kwargs)

    def _paiement_en_attente(self, ids):
        """Paiement en attente de l'inventeur portant exactement sur ces annonces, sinon None."""
        try:
            voulues = {int(i) for i in ids}
        except (TypeError, ValueError):
            return None
        if not voulues:
            return None
        candidats = self.get_queryset().filter(statut='en_attente', declarations__in=voulues).distinct()
        for paiement in candidats:
            if {d.pk for d in paiement.declarations.all()} == voulues:
                return paiement
        return None

    def perform_create(self, serializer):
        serializer.save(
            inventeur=self.request.user,
            montant=Decimal(settings.FRAIS_DECLARATION_FCFA),
        )

    @action(detail=True, methods=['post'])
    def initier_paiement(self, request, pk=None):
        """
        Initie le paiement et retourne le lien de paiement. Corps : {"moyen": "wave"}
        (wave, orange, mtn, moov, djamo ; obligatoire avec Jèko).
        """
        paiement = self.get_object()
        if paiement.statut == 'paye':
            return Response({'erreur': 'Ce paiement a déjà été effectué'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            moyen = moyen_choisi(request.data)
        except ErreurPaiement as exc:
            return Response({'erreur': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        existant = services.lien_paiement_existant(paiement, moyen)
        if existant is not None and paiement.statut == 'en_attente':
            lien, reference = existant.lien_paiement, existant.reference
        else:
            # L'appel au prestataire se fait hors transaction : la ligne n'est
            # verrouillée que le temps d'enregistrer la référence.
            reference = nouvelle_reference('DEC')
            try:
                demande = initier_paiement(reference, paiement.montant, moyen)
                paiement = services.preparer_paiement_declaration(paiement, reference, demande, moyen)
                lien = demande.lien
            except ErreurPaiement as exc:
                return Response({'erreur': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            except services.ErreurMetier as exc:
                return Response({'erreur': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            'lien_paiement': lien,
            'reference': reference,
            'montant': paiement.montant,
            'message': 'Procédez au paiement via ce lien'
        }, status=status.HTTP_200_OK)
