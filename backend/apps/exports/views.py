import csv
import zipfile
from html import escape
from io import BytesIO, StringIO
from pathlib import Path

from django.http import HttpResponse
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.attributions.models import Attribution
from .models import EnregistrementExport
from .permissions import PeutExporter
from .serializers import EnregistrementExportSerializer


class ExporterAttributionsView(APIView):
    permission_classes = (PeutExporter,)
    entetes = (
        "Référence", "Identifiant personne", "Nom", "Prénoms",
        "Type de carte", "Numéro", "Statut", "Début validité",
        "Fin validité",
    )

    @staticmethod
    def _valeur_securisee(valeur):
        texte = str(valeur or "")
        if texte.startswith(("=", "+", "-", "@", "\t", "\r")):
            return "'" + texte
        return texte

    def get(self, request):
        format_fichier = request.query_params.get("format", "csv").upper()
        formats_acceptes = {choix.value for choix in EnregistrementExport.Format}
        if format_fichier not in formats_acceptes:
            raise ValidationError({
                "format": f"Format invalide. Choisissez parmi : {', '.join(sorted(formats_acceptes))}.",
            })

        type_carte_id = self._identifiant_filtre(request, "type_carte")
        campagne_id = self._identifiant_filtre(request, "campagne")
        queryset = Attribution.objects.select_related("personne", "type_carte")
        if type_carte_id:
            queryset = queryset.filter(type_carte_id=type_carte_id)
        if campagne_id:
            queryset = queryset.filter(campagne_id=campagne_id)

        lignes = [
            [
                carte.reference,
                carte.personne.identifiant_interne,
                carte.personne.nom,
                carte.personne.prenoms,
                carte.type_carte.nom,
                carte.numero_carte,
                carte.get_statut_display(),
                carte.date_debut_validite,
                carte.date_fin_validite,
            ]
            for carte in queryset.iterator()
        ]
        contenu, content_type, extension = self._generer_contenu(
            format_fichier,
            lignes,
            queryset,
        )
        EnregistrementExport.objects.create(
            utilisateur=request.user,
            format_fichier=format_fichier,
            nombre_lignes=len(lignes),
            type_carte_id=type_carte_id,
            campagne_id=campagne_id,
        )
        reponse = HttpResponse(contenu, content_type=content_type)
        reponse["Content-Disposition"] = (
            f'attachment; filename="attributions.{extension}"'
        )
        return reponse

    @staticmethod
    def _identifiant_filtre(request, nom):
        valeur = request.query_params.get(nom)
        if valeur is None or valeur == "":
            return None
        try:
            identifiant = int(valeur)
        except ValueError as erreur:
            raise ValidationError({
                nom: "Un identifiant numérique est attendu.",
            }) from erreur
        if identifiant < 1:
            raise ValidationError({nom: "L'identifiant doit être positif."})
        return identifiant

    @classmethod
    def _csv(cls, lignes):
        tampon = StringIO()
        redacteur = csv.writer(tampon)
        redacteur.writerow(cls.entetes)
        redacteur.writerows(
            [cls._valeur_securisee(valeur) for valeur in ligne]
            for ligne in lignes
        )
        return "\ufeff" + tampon.getvalue()

    @classmethod
    def _generer_contenu(cls, format_fichier, lignes, queryset):
        if format_fichier == "CSV":
            return cls._csv(lignes), "text/csv; charset=utf-8", "csv"

        if format_fichier == "ZIP":
            tampon = BytesIO()
            with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as archive:
                archive.writestr("attributions.csv", cls._csv(lignes).encode("utf-8"))
                correspondances = StringIO()
                redacteur = csv.writer(correspondances)
                redacteur.writerow(("Identifiant personne", "Fichier photo"))
                for carte in queryset.iterator():
                    photo = carte.personne.photographie
                    if photo:
                        nom_photo = (
                            f"photos/{carte.personne.identifiant_interne}"
                            f"{Path(photo.name).suffix.lower()}"
                        )
                        with photo.open("rb") as contenu_photo:
                            archive.writestr(nom_photo, contenu_photo.read())
                        redacteur.writerow(
                            (carte.personne.identifiant_interne, nom_photo)
                        )
                archive.writestr(
                    "correspondance_photos.csv",
                    "\ufeff" + correspondances.getvalue(),
                )
            return tampon.getvalue(), "application/zip", "zip"

        if format_fichier == "XLSX":
            from openpyxl import Workbook

            classeur = Workbook(write_only=True)
            feuille = classeur.create_sheet("Attributions")
            feuille.append(cls.entetes)
            for ligne in lignes:
                feuille.append([cls._valeur_securisee(valeur) for valeur in ligne])
            tampon = BytesIO()
            classeur.save(tampon)
            return (
                tampon.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "xlsx",
            )

        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle

        tampon = BytesIO()
        document = SimpleDocTemplate(tampon, pagesize=landscape(A4))
        tableau = Table(
            [[escape(str(valeur or "")) for valeur in cls.entetes]]
            + [[escape(str(valeur or "")) for valeur in ligne] for ligne in lignes],
            repeatRows=1,
        )
        tableau.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#24456b")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
            ("FONTSIZE", (0, 0), (-1, -1), 7),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        document.build([tableau])
        return tampon.getvalue(), "application/pdf", "pdf"


class HistoriqueExportsView(generics.ListAPIView):
    serializer_class = EnregistrementExportSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        queryset = EnregistrementExport.objects.select_related(
            "utilisateur", "campagne", "type_carte"
        )
        if self.request.user.is_superuser:
            return queryset
        return queryset.filter(utilisateur=self.request.user)
