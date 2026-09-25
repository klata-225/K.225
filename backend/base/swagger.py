"""
Documentation OpenAPI : chaque route documente aussi ses réponses d'erreur,
au format commun {"erreur": "...", "champs": {...}} (voir base/exceptions.py).
"""
from drf_yasg import openapi
from drf_yasg.inspectors import SwaggerAutoSchema

INFO = openapi.Info(
    title="KLATA API",
    default_version='v1',
    description="API de récupération de documents perdus (Côte d'Ivoire). "
                "Authentification : en-tête « Authorization: Bearer <jeton d'accès> ».",
)

SCHEMA_ERREUR = openapi.Schema(
    type=openapi.TYPE_OBJECT,
    required=['erreur'],
    properties={
        'erreur': openapi.Schema(type=openapi.TYPE_STRING, description="Message lisible, en français"),
        'champs': openapi.Schema(
            type=openapi.TYPE_OBJECT,
            description="Erreurs de saisie par champ (formulaires seulement)",
            additional_properties=openapi.Schema(type=openapi.TYPE_ARRAY, items=openapi.Schema(type=openapi.TYPE_STRING)),
        ),
    },
)


class KlataAutoSchema(SwaggerAutoSchema):

    def get_response_serializers(self):
        reponses = super().get_response_serializers()
        erreurs = {
            '400': "Données invalides ou opération refusée",
            '404': "Ressource introuvable",
        }
        if self.view.get_permissions() and not all(
            type(p).__name__ == 'AllowAny' for p in self.view.get_permissions()
        ):
            erreurs['401'] = "Connexion requise"
            erreurs['403'] = "Accès refusé"
        for code, description in erreurs.items():
            reponses.setdefault(code, openapi.Response(description, SCHEMA_ERREUR))
        return reponses
