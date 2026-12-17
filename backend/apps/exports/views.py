import csv
import zipfile
from html import escape
from io import BytesIO, StringIO
from pathlib import Path

from django.http import HttpResponse
from django.db.models import Count
from rest_framework import generics, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attributions.models import Attribution
from apps.types_cartes.models import ChampCarte
from .models import EnregistrementExport, ProfilExport
from .permissions import PeutExporter
from .serializers import EnregistrementExportSerializer, ProfilExportSerializer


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
        queryset = self._queryset(request)
        if type_carte_id:
            queryset = queryset.filter(type_carte_id=type_carte_id)
        if campagne_id:
            queryset = queryset.filter(campagne_id=campagne_id)

        if request.query_params.get("inclure_non_valides") != "true":
            queryset = queryset.filter(
                statut__in=self.statuts_exportables
            )

        profile_id = request.query_params.get("profil")
        profile = None
        if profile_id:
            try:
                profile = ProfilExport.objects.get(
                    pk=int(profile_id),
                    utilisateur=request.user,
                )
            except (ValueError, ProfilExport.DoesNotExist) as erreur:
                raise ValidationError({"profil": "Profil d’export invalide."}) from erreur
            if profile.type_carte_id and profile.type_carte_id != type_carte_id:
                raise ValidationError({
                    "profil": "Ce profil appartient à un autre type de carte."
                })
            if "format" not in request.query_params:
                format_fichier = profile.format_fichier

        fields = profile.champs if profile else self.champs_par_defaut
        type_ids = set(queryset.values_list("type_carte_id", flat=True))
        configured_fields = {
            f"champ:{champ.code}": champ
            for champ in ChampCarte.objects.filter(
                type_carte_id__in=type_ids,
                actif=True,
                visible_export=True,
            )
        }
        unknown = [
            field["code"]
            for field in fields
            if field["code"] not in self.champs_fixes
            and field["code"] not in configured_fields
        ]
        if unknown:
            raise ValidationError({
                "champs": f"Champ(s) non exportable(s) : {', '.join(unknown)}."
            })

        headers = [field["libelle"] for field in fields]
        cartes = list(
            queryset.select_related(
                "personne",
                "type_carte",
                "demande_origine",
            ).prefetch_related("personne__identifiants")
        )
        lignes = [
            [self._valeur(carte, field["code"]) for field in fields]
            for carte in cartes
        ]
        contenu, content_type, extension = self._generer_contenu(
            format_fichier,
            lignes,
            headers,
            cartes,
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
    statuts_exportables = (
    Attribution.Statut.PRETE_PRODUCTION,
    Attribution.Statut.EN_PRODUCTION,
    Attribution.Statut.PRODUITE,
    Attribution.Statut.PRETE_DELIVRANCE,
    Attribution.Statut.DELIVREE,
    Attribution.Statut.ACTIVE,
    Attribution.Statut.EXPIREE,
    )
    champs_fixes = {
        "reference": "Référence",
        "identifiant_interne": "Identifiant personne",
        "matricule": "Matricule",
        "nom": "Nom",
        "prenoms": "Prénoms",
        "type_carte": "Type de carte",
        "numero_carte": "Numéro",
        "statut": "Statut",
        "date_debut_validite": "Début validité",
        "date_fin_validite": "Fin validité",
        "photo": "Photo",
    }
    champs_par_defaut = [
        {"code": code, "libelle": label}
        for code, label in champs_fixes.items()
        if code != "photo"
    ]

    @staticmethod
    def _queryset(request):
        return Attribution.objects.select_related("personne", "type_carte")

    @classmethod
    def _valeur(cls, attribution, code):
        personne = attribution.personne
        if code == "reference":
            return attribution.reference
        if code == "identifiant_interne":
            return personne.identifiant_interne
        if code == "matricule":
            return next(
                (
                    identifiant.valeur
                    for identifiant in personne.identifiants.all()
                    if identifiant.type_identifiant == "MATRICULE_ETUDIANT"
                ),
                "",
            )
        if code == "nom":
            return personne.nom
        if code == "prenoms":
            return personne.prenoms
        if code == "type_carte":
            return attribution.type_carte.nom
        if code == "numero_carte":
            return attribution.numero_carte
        if code == "statut":
            return attribution.get_statut_display()
        if code == "date_debut_validite":
            return attribution.date_debut_validite
        if code == "date_fin_validite":
            return attribution.date_fin_validite
        if code == "photo":
            if not personne.photographie:
                return ""
            return (
                f"{personne.identifiant_interne}"
                f"{Path(personne.photographie.name).suffix.lower()}"
            )
        if code.startswith("champ:"):
            return attribution.demande_origine.informations_specifiques.get(
                code.removeprefix("champ:")
            )
        return ""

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
    def _csv(cls, lignes, headers):
        tampon = StringIO()
        redacteur = csv.writer(tampon)
        redacteur.writerow(headers)
        redacteur.writerows(
            [cls._valeur_securisee(valeur) for valeur in ligne]
            for ligne in lignes
        )
        return "\ufeff" + tampon.getvalue()

    @classmethod
    def _generer_contenu(cls, format_fichier, lignes, headers, attributions):
        if format_fichier == "CSV":
            return cls._csv(lignes, headers), "text/csv; charset=utf-8", "csv"

        if format_fichier == "ZIP":
            tampon = BytesIO()
            with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as archive:
                archive.writestr("attributions.csv", cls._csv(lignes, headers).encode("utf-8"))
                correspondances = StringIO()
                redacteur = csv.writer(correspondances)
                redacteur.writerow(("Identifiant personne", "Fichier photo"))
                for carte in attributions:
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
            feuille.append(headers)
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
            [[escape(str(valeur or "")) for valeur in headers]]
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


class ApercuExportView(APIView):
    permission_classes = (PeutExporter,)

    def get(self, request):
        queryset = Attribution.objects.select_related("personne", "type_carte")
        campagne = request.query_params.get("campagne")
        type_carte = request.query_params.get("type_carte")
        if campagne:
            queryset = queryset.filter(campagne_id=ExporterAttributionsView._identifiant_filtre(
                request,
                "campagne",
            ))
        if type_carte:
            queryset = queryset.filter(type_carte_id=ExporterAttributionsView._identifiant_filtre(
                request,
                "type_carte",
            ))

        non_valides = request.query_params.get("inclure_non_valides") == "true"
        total_query = queryset
        if not non_valides:
            queryset = queryset.filter(statut__in=ExporterAttributionsView.statuts_exportables)
        total = queryset.count()
        avec_photo = queryset.exclude(personne__photographie="").count()
        valid_count = total_query.filter(
            statut__in=ExporterAttributionsView.statuts_exportables
        ).count()
        incomplets = 0
        cards = queryset.select_related("demande_origine", "type_carte")
        for card in cards.iterator():
            required_fields = card.type_carte.champs.filter(
                actif=True,
                obligatoire=True,
            ).values_list("code", flat=True)
            data = card.demande_origine.informations_specifiques
            if any(data.get(code) in (None, "", []) for code in required_fields):
                incomplets += 1
        doublons = (
            queryset.values("personne_id")
            .annotate(nombre=Count("id"))
            .filter(nombre__gt=1)
            .count()
        )
        return Response({
            "nombre_selectionne": total,
            "nombre_dossiers": total,
            "nombre_personnes": queryset.values("personne_id").distinct().count(),
            "nombre_dossiers_valides": valid_count,
            "photographies_disponibles": avec_photo,
            "photographies_manquantes": total - avec_photo,
            "dossiers_incomplets": incomplets,
            "doublons_potentiels": doublons,
            "inclut_non_valides": non_valides,
        })


class ProfilExportViewSet(viewsets.ModelViewSet):
    serializer_class = ProfilExportSerializer
    permission_classes = (PeutExporter,)

    def get_queryset(self):
        return ProfilExport.objects.filter(utilisateur=self.request.user).select_related(
            "type_carte"
        )

    def perform_create(self, serializer):
        serializer.save(utilisateur=self.request.user)
