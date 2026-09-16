from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from backend.document.models.perdu import DeclarationPerte
from backend.document.models.trouver import DeclarationDecouverte
from backend.document.serializers.perdu_serializer import DeclarationPerteSerializer


class DeclarationPerteViewSet(viewsets.ModelViewSet):
    """
    Viewset pour les déclarations de perte.
    La recherche est publique.
    Les détails nécessitent une connexion.
    """
    serializer_class = DeclarationPerteSerializer

    def get_permissions(self):
        """
        Permissions différentes selon l'action.
        """
        if self.action == 'rechercher':
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        """
        Chaque perdant voit seulement ses propres déclarations.
        """
        return DeclarationPerte.objects.filter(
            perdant=self.request.user,
            active=True
        )

    def perform_create(self, serializer):
        """
        Assigne automatiquement le perdant connecté.
        """
        serializer.save(perdant=self.request.user)

    @action(detail=False, methods=['post'],
            permission_classes=[permissions.AllowAny])
    def rechercher(self, request):
        """
        Recherche publique — retourne juste oui ou non.
        Pas de détails sans connexion.
        """
        type_document_val = request.data.get('type_document')
        nom_proprietaire = request.data.get('nom_proprietaire')
        numero_document = request.data.get('numero_document')
        
        if not type_document_val or (not nom_proprietaire and not numero_document):
            return Response({
                'erreur': 'Veuillez renseigner le type de document et au moins le nom ou le numéro.'
            }, status=status.HTTP_400_BAD_REQUEST)

        from backend.document.models.type_document import TypeDocument
        from django.db.models import Q

        # Résolution du type de document (par ID ou par Nom)
        if isinstance(type_document_val, str) and not type_document_val.isdigit():
            # Conversion de "carte-bancaire" -> "CARTE_BANCAIRE"
            code_nom = type_document_val.replace('-', '_').upper()
            try:
                type_doc_obj = TypeDocument.objects.get(nom=code_nom)
                type_document = type_doc_obj.id
            except TypeDocument.DoesNotExist:
                return Response({'erreur': 'Type de document invalide'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            type_document = type_document_val

        # Cherche une correspondance dans les déclarations de découverte
        filtre_base = Q(
            type_document=type_document,
            statut='en_attente',
            active=True
        )

        conditions = Q()
        if numero_document:
            conditions |= Q(numero_document__iexact=numero_document.strip())
        if nom_proprietaire:
            conditions |= Q(nom_sur_document__icontains=nom_proprietaire.strip())

        correspondances = DeclarationDecouverte.objects.filter(filtre_base & conditions)

        if correspondances.exists():
            return Response({
                'correspondance': True,
                'message': 'Des documents correspondants ont été trouvés. '
                           'Inscrivez-vous pour voir les détails.',
                'nombre': correspondances.count()
            }, status=status.HTTP_200_OK)

        return Response({
            'correspondance': False,
            'message': 'Aucune correspondance trouvée. Revenez plus tard.'
        }, status=status.HTTP_200_OK)