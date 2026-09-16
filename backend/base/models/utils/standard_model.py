from django.db import models

#Create your models here.

class StandardModel(models.Model):

    class Meta:
        abstract = True
        ordering = ['-created_at']
        
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    active = models.BooleanField(default=True)