from django.apps import AppConfig


class BaseConfig(AppConfig):
    name = 'base'

    def ready(self):
        from django.db.models.signals import pre_save

        from base.images import nettoyer_images

        # Toute nouvelle photo, quel que soit le modèle, est réencodée sans métadonnées EXIF
        pre_save.connect(nettoyer_images, dispatch_uid='klata_nettoyer_images')
