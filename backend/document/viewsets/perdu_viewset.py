from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from base.authentification import JWTFacultative
from base.utils import empreinte_numero, normaliser_nom
from document.matching import (
    calculer_score,
    decouvertes_correspondantes,
    decouvertes_publiees,
    filtre_pays,
    nom_approchant,
)
from document.models.perdu import DeclarationPerte
from document.serializers.perdu_serializer import DeclarationPerteSerializer
from document.serializers.trouver_serializer import RechercheSerializer
from document.viewsets.mixins import DeclarationMixin


class DeclarationPerteViewSet(DeclarationMixin, viewsets.ModelViewSet):
    """
    Déclarations de perte.
    - Déclarer est possible sans compte : la déclaration est rattachée au
      compte créé plus tard avec le même numéro (vérifié par SMS).
    - La recherche est publique.
    - Consulter, modifier ou supprimer nécessite une connexion.
    """
    serializer_class = DeclarationPerteSerializer
    permission_classes = [permissions.IsAuthenticated]
    statut_modifiable = 'en_recherche'
    champ_dossier = 'declaration_perte'
    throttle_scope = None  # défini sur les actions publiques

    def get_permissions(self):
        if self.action == 'create':
            return [permissions.AllowAny()]
        return super().get_permissions()

    def get_throttles(self):
        if self.action == 'create' and not self.request.user.is_authenticated:
            self.throttle_scope = 'declaration_anonyme'
        return super().get_throttles()

    def get_queryset(self):
        """
        Chaque perdant voit seulement ses propres déclarations.
        """
        if getattr(self, 'swagger_fake_view', False):
            return DeclarationPerte.objects.none()
        return DeclarationPerte.objects.filter(
            perdant=self.request.user,
            active=True
        ).select_related('type_document')

    def perform_create(self, serializer):
        """
        Connecté : la déclaration est à lui, avec son numéro par défaut.
        Sans compte : elle attend le rattachement par telephone_contact.
        """
        utilisateur = self.request.user
        if utilisateur.is_authenticated:
            telephone = serializer.validated_data.get('telephone_contact') or utilisateur.telephone
            serializer.save(perdant=utilisateur, telephone_contact=telephone, numero_verifie=True)
        else:
            serializer.save(perdant=None, numero_verifie=False)

    @swagger_auto_schema(request_body=RechercheSerializer)
    @action(detail=False, methods=['post'],
            permission_classes=[permissions.AllowAny],
            authentication_classes=[JWTFacultative],
            throttle_scope='recherche')
    def rechercher(self, request):
        """
        Recherche publique des pièces trouvées. Il faut le numéro ou le nom
        complet exact : un nom partiel ne renvoie rien. Chaque résultat donne
        l'identifiant à réclamer, jamais le nom ni le numéro de la pièce.

        Sans connexion : seulement l'existence d'une correspondance exacte, avec
        l'identifiant (pour réclamer après connexion) et le type de pièce ; ni
        date ni lieu de découverte, et pas de recherche approchante (elle
        révélerait les pièces de personnes au nom voisin).
        Connecté : date et lieu de découverte, et recherche approchante.
        """
        connecte = request.user.is_authenticated
        serializer = RechercheSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        type_document = serializer.validated_data.get('type_document')
        numero = empreinte_numero(serializer.validated_data.get('numero_document'))
        nom = normaliser_nom(serializer.validated_data.get('nom_proprietaire'))
        pays = getattr(serializer.validated_data.get('pays_delivrance'), 'pk', None)

        # Le nom complet est toujours exigé : le numéro seul ne suffit pas à
        # savoir que la pièce de quelqu'un a été trouvée.
        candidats = (
            decouvertes_publiees().filter(nom_normalise=nom).filter(filtre_pays(pays)).select_related('type_document')
        )
        if type_document is not None:
            candidats = candidats.filter(type_document=type_document)
        if numero:
            candidats = candidats.filter(numero_normalise__in=(numero, ''))

        def resultat(c, approchant):
            if not connecte:
                return {'id': c.pk, 'type_document': c.type_document.slug}
            return {
                'id': c.pk,
                'type_document': c.type_document.slug,
                'date_decouverte': c.date_decouverte,
                'lieu_decouverte': c.lieu_decouverte,
                'approchant': approchant,
            }

        resultats = [
            resultat(c, False)
            for c in candidats.order_by('-created_at')[:20]
            if calculer_score(numero, nom, c.numero_normalise, c.nom_normalise)
            or (not c.numero_normalise and c.nom_normalise == nom)
        ]

        # Rien d'exact : avec le type précisé, on accepte une petite faute ou un
        # autre ordre des mots (personnes connectées seulement)
        if connecte and not resultats and type_document is not None and nom:
            proches = (
                decouvertes_publiees().filter(type_document=type_document).filter(filtre_pays(pays))
                .select_related('type_document').order_by('-created_at')[:500]
            )
            resultats = [
                resultat(c, True)
                for c in proches
                if nom_approchant(nom, c.nom_normalise)
                and (not numero or not c.numero_normalise or c.numero_normalise == numero)
            ][:5]
        if resultats:
            return Response({
                'correspondance': True,
                'message': 'Une pièce correspondante a été trouvée. Connectez-vous pour la réclamer.',
                'resultats': resultats,
            }, status=status.HTTP_200_OK)

        return Response({
            'correspondance': False,
            'message': 'Aucune correspondance trouvée. Déclarez votre perte pour être alerté.',
            'resultats': [],
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'])
    def correspondances(self, request):
        """
        Pièces trouvées, encore disponibles, qui correspondent à mes pertes en
        recherche. Mêmes informations que la recherche publique (ni nom ni
        numéro), avec la déclaration de perte à utiliser pour réclamer.
        """
        from transaction.models import Transaction

        deja_reclamees = set(
            Transaction.objects.filter(perdant=request.user).values_list('declaration_decouverte_id', flat=True)
        )
        resultats = []
        for perte in self.get_queryset().filter(statut='en_recherche'):
            for decouverte in decouvertes_correspondantes(perte):
                if decouverte.pk in deja_reclamees:
                    continue
                resultats.append({
                    'perte': perte.pk,
                    'decouverte': decouverte.pk,
                    'type_document': decouverte.type_document.slug,
                    'date_decouverte': decouverte.date_decouverte,
                    'lieu_decouverte': decouverte.lieu_decouverte,
                })
        return Response(resultats, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], permission_classes=[permissions.AllowAny],
            authentication_classes=[], throttle_scope='recherche')
    def suivi(self, request):
        """
        Suivi sans compte : numéro de suivi (PER-XXXXXX) et téléphone laissé à la
        déclaration. Ne renvoie que l'état de la déclaration, jamais son contenu.
        """
        from base.utils import normaliser_telephone

        reference = str(request.data.get('reference', '')).strip().upper()
        telephone = normaliser_telephone(str(request.data.get('telephone', '')))
        if telephone and not telephone.startswith('+'):
            chiffres = ''.join(c for c in telephone if c.isdigit())
            telephone = f'+225{chiffres}' if len(chiffres) == 10 else telephone
        perte = DeclarationPerte.objects.filter(reference_suivi=reference, active=True).select_related(
            'type_document'
        ).first() if reference else None
        if perte is None or perte.telephone_contact != telephone:
            return Response({'erreur': "Aucune déclaration ne correspond à ce numéro de suivi et ce téléphone."},
                            status=status.HTTP_404_NOT_FOUND)
        return Response({
            'reference': perte.reference_suivi,
            'type_document': perte.type_document.slug,
            'statut': perte.statut,
            'statut_libelle': perte.get_statut_display(),
            'date_perte': perte.date_perte,
            'declaree_le': perte.created_at,
            'compte_cree': perte.perdant_id is not None,
            # Nombre seulement : ni nom, ni lieu, ni photo sans compte
            'pieces_correspondantes': len(decouvertes_correspondantes(perte)) if perte.statut == 'en_recherche' else 0,
        })

