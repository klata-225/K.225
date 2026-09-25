from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response


class DeclarationMixin:
    """
    Comportement commun aux déclarations :
    - modification uniquement tant qu'aucune correspondance n'est trouvée ;
    - suppression « douce » (active=False) au lieu d'un effacement.
    """
    statut_modifiable = None
    champ_dossier = None  # champ du dossier qui pointe vers la déclaration
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ['get', 'post', 'patch', 'delete', 'head', 'options']

    def _verifier_modifiable(self, declaration):
        from transaction.services import dossiers_actifs_sur
        if declaration.statut != self.statut_modifiable or dossiers_actifs_sur(**{
            self.champ_dossier: declaration,
        }).exists():
            raise ValidationError(
                {'erreur': "Cette déclaration ne peut plus être modifiée : une demande est en cours."}
            )

    def perform_update(self, serializer):
        self._verifier_modifiable(serializer.instance)
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        declaration = self.get_object()
        self._verifier_modifiable(declaration)
        declaration.active = False
        declaration.statut = 'cloture'
        declaration.save(update_fields=['active', 'statut', 'updated_at'])
        return Response(status=status.HTTP_204_NO_CONTENT)
