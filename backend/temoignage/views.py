from django.db import IntegrityError, transaction
from django.db.models import Avg, Count
from drf_yasg.utils import swagger_auto_schema
from rest_framework import mixins, permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from base.exceptions import erreur
from base.throttles import LecturePubliqueThrottle
from temoignage.models import Temoignage


class TemoignageSerializer(serializers.ModelSerializer):
    nom = serializers.CharField(source='nom_affiche', read_only=True)
    type_document = serializers.SerializerMethodField()

    class Meta:
        model = Temoignage
        fields = ['id', 'dossier', 'nom', 'role', 'type_document', 'note', 'texte', 'created_at']
        read_only_fields = ['id', 'nom', 'role', 'type_document', 'created_at']
        extra_kwargs = {'dossier': {'write_only': True}}

    def get_type_document(self, obj):
        decouverte = obj.dossier.declaration_decouverte
        return decouverte.type_document.get_nom_display() if decouverte else None

    def validate_dossier(self, dossier):
        utilisateur = self.context['request'].user
        if utilisateur.pk not in (dossier.perdant_id, dossier.inventeur_id):
            raise serializers.ValidationError("Ce dossier n'est pas le vôtre.")
        if dossier.statut != 'libere':
            raise serializers.ValidationError("Vous pourrez donner votre avis une fois la pièce restituée.")
        if Temoignage.objects.filter(dossier=dossier, auteur=utilisateur).exists():
            raise serializers.ValidationError("Vous avez déjà donné votre avis sur ce dossier.")
        return dossier


class TemoignageViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """
    Témoignages publiés (liste publique) ; une personne connectée peut en
    laisser un sur un dossier terminé dont elle fait partie.
    """
    serializer_class = TemoignageSerializer

    def get_throttles(self):
        if self.action in ('list', 'statistiques'):
            return [LecturePubliqueThrottle()]
        return super().get_throttles()

    def get_permissions(self):
        if self.action in ('list', 'statistiques'):
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        return Temoignage.objects.filter(publie=True, active=True).select_related(
            'auteur', 'dossier__declaration_decouverte__type_document'
        )

    def perform_create(self, serializer):
        dossier = serializer.validated_data['dossier']
        role = 'PROPRIETAIRE' if dossier.perdant_id == self.request.user.pk else 'INVENTEUR'
        serializer.save(auteur=self.request.user, role=role)

    def create(self, request, *args, **kwargs):
        # Filet de sécurité si deux envois arrivent en même temps
        try:
            with transaction.atomic():
                return super().create(request, *args, **kwargs)
        except IntegrityError:
            return erreur("Vous avez déjà donné votre avis sur ce dossier.")

    @swagger_auto_schema(responses={200: 'moyenne, nombre'})
    @action(detail=False, methods=['get'])
    def statistiques(self, request):
        stats = self.get_queryset().aggregate(moyenne=Avg('note'), nombre=Count('id'))
        moyenne = round(stats['moyenne'], 1) if stats['moyenne'] is not None else None
        return Response({'moyenne': moyenne, 'nombre': stats['nombre']}, status=status.HTTP_200_OK)

