from rest_framework import serializers


class WebhookSerializer(serializers.Serializer):
    """
    Notification envoyée par Genius Pay après un paiement.
    """
    reference = serializers.CharField(max_length=100)
    statut = serializers.ChoiceField(
        choices=['SUCCESS', 'FAILED', 'PENDING']
    )
    montant = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
    )
    telephone = serializers.CharField(
        max_length=20,
        required=False,
        allow_blank=True
    )
