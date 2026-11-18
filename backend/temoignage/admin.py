from django.contrib import admin
from unfold.admin import ModelAdmin

from temoignage.models import Temoignage


@admin.register(Temoignage)
class TemoignageAdmin(ModelAdmin):
    """Décocher « Publié » pour masquer un témoignage inapproprié."""
    list_display = ['auteur', 'role', 'note', 'publie', 'created_at']
    list_filter = ['publie', 'note', 'role']
    search_fields = ['texte', 'auteur__telephone']
    readonly_fields = ['dossier', 'auteur', 'role', 'note', 'texte', 'created_at', 'updated_at']
    list_editable = ['publie']
