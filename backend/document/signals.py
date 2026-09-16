from django.db.models.signals import post_save
from django.dispatch import receiver
from django.db.models import Q
from backend.document.models.perdu import DeclarationPerte
from backend.document.models.trouver import DeclarationDecouverte
from transaction.models.transaction import Transaction
from backend.notification.models.notification import Notification

import threading
import unicodedata

def normalize_text(text):
    if not text:
        return ""
    # Remove accents and convert to upper
    text = unicodedata.normalize('NFD', text).encode('ascii', 'ignore').decode('utf-8')
    return text.strip().upper()

def async_match_perte(instance_id):
    from django.db import connection
    try:
        instance = DeclarationPerte.objects.get(id=instance_id)
        if instance.statut != 'en_recherche' or not instance.active:
            return

        filtre = Q(
            type_document=instance.type_document,
            statut='en_attente',
            active=True
        )
        candidates = DeclarationDecouverte.objects.filter(filtre)
        
        nom_p_norm = normalize_text(instance.nom_proprietaire)
        num_p_norm = normalize_text(instance.numero_document)
        
        best_match = None
        for decouverte in candidates:
            num_d_norm = normalize_text(decouverte.numero_document)
            nom_d_norm = normalize_text(decouverte.nom_sur_document)
            
            if (num_p_norm and num_d_norm and num_p_norm == num_d_norm):
                best_match = decouverte
                break
            if (nom_p_norm and nom_d_norm and (nom_p_norm in nom_d_norm or nom_d_norm in nom_p_norm)):
                best_match = decouverte
                break
                
        if best_match:
            creer_match(instance, best_match)
    finally:
        connection.close()

def async_match_decouverte(instance_id):
    from django.db import connection
    try:
        instance = DeclarationDecouverte.objects.get(id=instance_id)
        if instance.statut != 'en_attente' or not instance.active:
            return

        filtre = Q(
            type_document=instance.type_document,
            statut='en_recherche',
            active=True
        )
        candidates = DeclarationPerte.objects.filter(filtre)
        
        nom_d_norm = normalize_text(instance.nom_sur_document)
        num_d_norm = normalize_text(instance.numero_document)
        
        best_match = None
        for perte in candidates:
            num_p_norm = normalize_text(perte.numero_document)
            nom_p_norm = normalize_text(perte.nom_proprietaire)
            
            if (num_p_norm and num_d_norm and num_p_norm == num_d_norm):
                best_match = perte
                break
            if (nom_p_norm and nom_d_norm and (nom_p_norm in nom_d_norm or nom_d_norm in nom_p_norm)):
                best_match = perte
                break
                
        if best_match:
            creer_match(perte, instance)
    finally:
        connection.close()

from django.db import transaction
from django.conf import settings

@receiver(post_save, sender=DeclarationPerte)
def match_declaration_perte(sender, instance, created, **kwargs):
    if instance.statut != 'en_recherche' or not instance.active:
        return
    if getattr(settings, 'TESTING', False):
        async_match_perte(instance.id)
    else:
        transaction.on_commit(lambda: threading.Thread(target=async_match_perte, args=(instance.id,)).start())

@receiver(post_save, sender=DeclarationDecouverte)
def match_declaration_decouverte(sender, instance, created, **kwargs):
    if instance.statut != 'en_attente' or not instance.active:
        return
    if getattr(settings, 'TESTING', False):
        async_match_decouverte(instance.id)
    else:
        transaction.on_commit(lambda: threading.Thread(target=async_match_decouverte, args=(instance.id,)).start())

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
