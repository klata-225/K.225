from django.db.models.signals import post_save
from django.dispatch import receiver
from django.db.models import Q
from document.models.perdu import DeclarationPerte
from document.models.trouver import DeclarationDecouverte
from transaction.models.transaction import Transaction
from notification.models.notification import Notification

@receiver(post_save, sender=DeclarationPerte)
def match_declaration_perte(sender, instance, created, **kwargs):
    """
    Se déclenche lors de l'enregistrement d'une déclaration de perte.
    Cherche une correspondance parmi les déclarations de découverte.
    """
    if instance.statut != 'en_recherche' or not instance.active:
        return

    # Recherche d'un document trouvé correspondant
    filtre = Q(
        type_document=instance.type_document,
        statut='en_attente',
        active=True
    )
    
    conditions = Q()
    if instance.numero_document:
        conditions |= Q(numero_document__iexact=instance.numero_document.strip())
    if instance.nom_proprietaire:
        conditions |= Q(nom_sur_document__icontains=instance.nom_proprietaire.strip())
        
    decouverte = DeclarationDecouverte.objects.filter(filtre & conditions).first()
    if decouverte:
        creer_match(instance, decouverte)

@receiver(post_save, sender=DeclarationDecouverte)
def match_declaration_decouverte(sender, instance, created, **kwargs):
    """
    Se déclenche lors de l'enregistrement d'une déclaration de découverte.
    Cherche une correspondance parmi les déclarations de perte.
    """
    if instance.statut != 'en_attente' or not instance.active:
        return

    # Recherche d'un document perdu correspondant
    filtre = Q(
        type_document=instance.type_document,
        statut='en_recherche',
        active=True
    )
    
    conditions = Q()
    if instance.numero_document:
        conditions |= Q(numero_document__iexact=instance.numero_document.strip())
    if instance.nom_sur_document:
        conditions |= Q(nom_proprietaire__icontains=instance.nom_sur_document.strip())
        
    perte = DeclarationPerte.objects.filter(filtre & conditions).first()
    if perte:
        creer_match(perte, instance)

def creer_match(perte, decouverte):
    """
    Crée le lien entre la perte et la découverte, génère la transaction de séquestre
    et notifie les deux parties.
    """
    # 1. Mise à jour des statuts
    perte.statut = 'match_trouve'
    perte.save(update_fields=['statut'])
    
    decouverte.statut = 'matche'
    decouverte.save(update_fields=['statut'])
    
    # 2. Création de la Transaction
    transaction = Transaction.objects.create(
        perdant=perte.perdant,
        inventeur=decouverte.inventeur,
        declaration_perte=perte,
        declaration_decouverte=decouverte,
        montant_recompense=perte.type_document.montant_recompense,
        commission_klata=perte.type_document.commission_klata,
        montant_inventeur=perte.type_document.montant_inventeur,
        statut='en_attente'
    )
    
    # 3. Envoi des notifications
    # Notification au perdant
    if perte.perdant:
        Notification.objects.create(
            destinataire=perte.perdant,
            titre="Correspondance trouvée ! 🎉",
            message=f"Une correspondance a été trouvée pour votre {perte.type_document}. Veuillez payer la récompense de {transaction.montant_recompense} FCFA en séquestre pour organiser la récupération sécurisée.",
            type_notif='MATCH',
            canal='LES_DEUX'
        )
        
    # Notification à l'inventeur (trouveur)
    if decouverte.inventeur:
        Notification.objects.create(
            destinataire=decouverte.inventeur,
            titre="Propriétaire localisé ! 📄",
            message=f"Le propriétaire de votre document trouvé ({decouverte.type_document}) a été identifié. Dès qu'il aura séquestré le paiement, vous serez mis en relation pour un échange sécurisé.",
            type_notif='MATCH',
            canal='LES_DEUX'
        )
