from django.contrib import admin

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("titre", "utilisateur", "lue", "cree_le")
    list_filter = ("lue", "cree_le")
    search_fields = ("titre", "message", "utilisateur__email")
