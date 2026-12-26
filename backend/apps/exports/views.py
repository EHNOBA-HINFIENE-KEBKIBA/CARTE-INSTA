import csv
import json
import zipfile
from html import escape
from io import BytesIO, StringIO
from pathlib import Path

from django.http import HttpResponse
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attributions.models import Attribution
from apps.demandes.models import DemandeCarte
from apps.demandes.views import demandes_accessibles_par
from apps.structures.utils import structure_et_descendants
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
        structure_id = self._identifiant_filtre(request, "structure")
        queryset = self._queryset(request)
        if type_carte_id:
            queryset = queryset.filter(type_carte_id=type_carte_id)
        if campagne_id:
            queryset = queryset.filter(campagne_id=campagne_id)
        if structure_id:
            queryset = queryset.filter(
                personne__appartenances__structure_id__in=structure_et_descendants(
                    structure_id
                )
            ).distinct()
        statut = request.query_params.get("statut")
        if statut:
            if statut not in Attribution.Statut.values:
                raise ValidationError({"statut": "Statut d’attribution invalide."})
            queryset = queryset.filter(statut=statut)
        personnes = self._identifiants_multiples(request, "personne")
        if personnes:
            queryset = queryset.filter(personne_id__in=personnes)

        inclure_non_valides = (
            request.query_params.get("inclure_non_valides") == "true"
        )
        if not inclure_non_valides:
            queryset = queryset.filter(
                statut__in=self.statuts_exportables,
                demande_origine__statut__in=(
                    DemandeCarte.Statut.VALIDEE,
                    DemandeCarte.Statut.CONVERTIE,
                ),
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

        if profile:
            fields = profile.champs
        elif "champs" in request.query_params:
            try:
                fields = json.loads(request.query_params["champs"])
            except json.JSONDecodeError as erreur:
                raise ValidationError({"champs": "La sélection de colonnes est invalide."}) from erreur
            if (
                not isinstance(fields, list)
                or not fields
                or any(
                    not isinstance(field, dict)
                    or not isinstance(field.get("code"), str)
                    or not field["code"].strip()
                    or not isinstance(field.get("libelle"), str)
                    or not field["libelle"].strip()
                    for field in fields
                )
            ):
                raise ValidationError({"champs": "Chaque colonne doit avoir un code et un libellé."})
            field_codes = [field["code"] for field in fields]
            if len(set(field_codes)) != len(field_codes):
                raise ValidationError({"champs": "Les colonnes sélectionnées doivent être uniques."})
        else:
            fields = self.champs_par_defaut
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
            criteres={
                "structure": structure_id,
                "campagne": campagne_id,
                "type_carte": type_carte_id,
                "statut": statut,
                "personnes": personnes,
                "inclure_non_valides": inclure_non_valides,
                "profil": profile.pk if profile else None,
            },
        )
        reponse = HttpResponse(contenu, content_type=content_type)
        reponse["Content-Disposition"] = (
            f'attachment; filename="attributions.{extension}"'
        )
        return reponse
    statuts_exportables = (
        Attribution.Statut.EN_PREPARATION,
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
    def _identifiants_multiples(cls, request, nom):
        valeurs = request.query_params.getlist(nom)
        if not valeurs:
            return []
        resultat = []
        for valeur in valeurs:
            try:
                identifiant = int(valeur)
            except ValueError as erreur:
                raise ValidationError({
                    nom: "Des identifiants numériques sont attendus.",
                }) from erreur
            if identifiant < 1:
                raise ValidationError({
                    nom: "Les identifiants doivent être positifs.",
                })
            resultat.append(identifiant)
        return list(dict.fromkeys(resultat))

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
            dossier_export = f"EXPORT_CARTE_INSTA_{timezone.now():%Y%m%d_%H%M%S}"
            with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as archive:
                archive.writestr(
                    f"{dossier_export}/01_DONNEES/attributions.csv",
                    cls._csv(lignes, headers).encode("utf-8"),
                )
                correspondances = StringIO()
                redacteur = csv.writer(correspondances)
                redacteur.writerow(("Identifiant personne", "Fichier photo"))
                for carte in attributions:
                    photo = carte.personne.photographie
                    if photo:
                        nom_photo = (
                            f"02_PHOTOS/{carte.personne.identifiant_interne}"
                            f"{Path(photo.name).suffix.lower()}"
                        )
                        with photo.open("rb") as contenu_photo:
                            archive.writestr(
                                f"{dossier_export}/{nom_photo}",
                                contenu_photo.read(),
                            )
                        redacteur.writerow(
                            (carte.personne.identifiant_interne, nom_photo)
                        )
                archive.writestr(
                    f"{dossier_export}/03_DOCUMENTATION/correspondance_photos.csv",
                    "\ufeff" + correspondances.getvalue(),
                )
                archive.writestr(
                    f"{dossier_export}/03_DOCUMENTATION/Notice_exportation.txt",
                    "Les fichiers CSV sont dans 01_DONNEES. "
                    "Les photos sont nommées selon l’identifiant interne dans 02_PHOTOS. "
                    "Le fichier de correspondance associe chaque personne à sa photo.",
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


class ExporterDemandesView(APIView):
    permission_classes = (PeutExporter,)

    def get(self, request):
        queryset = demandes_accessibles_par(request.user).select_related(
            "personne",
            "type_carte",
            "campagne",
            "agent_responsable",
        ).prefetch_related("personne__identifiants")

        campagne = request.query_params.get("campagne")
        type_carte = request.query_params.get("type_carte")
        statut = request.query_params.get("statut")
        source = request.query_params.get("source")
        agent = request.query_params.get("agent")
        structure = request.query_params.get("structure")
        departement = request.query_params.get("departement")
        filiere = request.query_params.get("filiere")
        niveau = request.query_params.get("niveau")
        date_debut = request.query_params.get("date_debut")
        date_fin = request.query_params.get("date_fin")
        recherche = request.query_params.get("recherche", "").strip()

        def positive(identifier, name):
            if not identifier:
                return None
            if not identifier.isdigit() or int(identifier) < 1:
                raise ValidationError({
                    name: "Un identifiant positif est attendu.",
                })
            return int(identifier)

        campagne_id = positive(campagne, "campagne")
        type_carte_id = positive(type_carte, "type_carte")
        agent_id = positive(agent, "agent")
        structure_id = positive(structure, "structure")
        departement_id = positive(departement, "departement")
        filiere_id = positive(filiere, "filiere")
        niveau_id = positive(niveau, "niveau")

        if campagne_id:
            queryset = queryset.filter(campagne_id=campagne_id)
        if type_carte_id:
            queryset = queryset.filter(type_carte_id=type_carte_id)
        if agent_id:
            queryset = queryset.filter(agent_responsable_id=agent_id)
        if structure_id:
            queryset = queryset.filter(
                personne__appartenances__structure_id__in=structure_et_descendants(
                    structure_id
                )
            ).distinct()
        if statut:
            if statut not in DemandeCarte.Statut.values:
                raise ValidationError({"statut": "Statut de recensement invalide."})
            queryset = queryset.filter(statut=statut)
        if source:
            if source not in DemandeCarte.SourceCollecte.values:
                raise ValidationError({"source": "Source de collecte invalide."})
            queryset = queryset.filter(source_collecte=source)
        if date_debut:
            queryset = queryset.filter(date_demande__gte=date_debut)
        if date_fin:
            queryset = queryset.filter(date_demande__lte=date_fin)
        if recherche:
            queryset = queryset.filter(
                Q(reference__icontains=recherche)
                | Q(personne__nom__icontains=recherche)
                | Q(personne__prenoms__icontains=recherche)
                | Q(personne__identifiant_interne__icontains=recherche)
                | Q(personne__identifiants__valeur__icontains=recherche)
            ).distinct()
        if departement_id:
            queryset = queryset.filter(
                personne__appartenances__structure_id=departement_id,
                personne__appartenances__active=True,
            )
        if filiere_id:
            queryset = queryset.filter(
                personne__appartenances__structure_id=filiere_id,
                personne__appartenances__active=True,
            )
        if niveau_id:
            queryset = queryset.filter(
                personne__appartenances__structure_id=niveau_id,
                personne__appartenances__active=True,
            )

        personnes = request.query_params.getlist("personne")
        if personnes:
            try:
                person_ids = [int(person) for person in personnes]
            except ValueError as erreur:
                raise ValidationError({
                    "personne": "Les identifiants de personne doivent être numériques.",
                }) from erreur
            queryset = queryset.filter(personne_id__in=person_ids)

        format_fichier = request.query_params.get("format", "csv").lower()
        if format_fichier != "csv":
            raise ValidationError({
                "format": "Format invalide. Utilisez CSV.",
            })

        buffer = StringIO()
        writer = csv.writer(buffer)
        writer.writerow([
            "Référence",
            "Identifiant personne",
            "Nom",
            "Prénoms",
            "Matricule",
            "Type de carte",
            "Campagne",
            "Date",
            "Source",
            "Statut",
        ])
        demandes = list(queryset.distinct())
        for demande in demandes:
            matricule = demande.personne.identifiants.values_list(
                "valeur", flat=True
            ).first()
            writer.writerow([
                demande.reference,
                demande.personne.identifiant_interne,
                demande.personne.nom,
                demande.personne.prenoms,
                matricule or "",
                demande.type_carte.nom,
                demande.campagne.nom if demande.campagne else "",
                demande.date_demande.isoformat(),
                demande.source_collecte,
                demande.statut,
            ])

        contenu = buffer.getvalue().encode("utf-8-sig")
        content_type = "text/csv"
        extension = "csv"

        EnregistrementExport.objects.create(
            utilisateur=request.user,
            format_fichier=format_fichier.upper() if format_fichier != "pdf" else "PDF",
            nombre_lignes=len(demandes),
            type_carte_id=type_carte_id,
            campagne_id=campagne_id,
            criteres={
                "module": "RECENSEMENT",
                "recherche": recherche,
                "structure": structure_id,
                "departement": departement_id,
                "filiere": filiere_id,
                "niveau": niveau_id,
                "statut": statut,
                "source": source,
                "agent": agent_id,
                "date_debut": date_debut,
                "date_fin": date_fin,
                "personnes": [int(person) for person in personnes] if personnes else [],
            },
        )
        response = HttpResponse(contenu, content_type=content_type)
        response["Content-Disposition"] = (
            f'attachment; filename="recensements-{timezone.localdate().isoformat()}.{extension}"'
        )
        return response


class ApercuExportView(APIView):
    permission_classes = (PeutExporter,)

    def get(self, request):
        queryset = Attribution.objects.select_related("personne", "type_carte")
        campagne = request.query_params.get("campagne")
        type_carte = request.query_params.get("type_carte")
        structure = request.query_params.get("structure")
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
        if structure:
            structure_id = ExporterAttributionsView._identifiant_filtre(
                request,
                "structure",
            )
            queryset = queryset.filter(
                personne__appartenances__structure_id__in=structure_et_descendants(
                    structure_id
                )
            ).distinct()
        statut = request.query_params.get("statut")
        if statut:
            if statut not in Attribution.Statut.values:
                raise ValidationError({"statut": "Statut d’attribution invalide."})
            queryset = queryset.filter(statut=statut)
        personnes = ExporterAttributionsView._identifiants_multiples(
            request,
            "personne",
        )
        if personnes:
            queryset = queryset.filter(personne_id__in=personnes)

        non_valides = request.query_params.get("inclure_non_valides") == "true"
        total_query = queryset
        if not non_valides:
            queryset = queryset.filter(
                statut__in=ExporterAttributionsView.statuts_exportables,
                demande_origine__statut__in=(
                    DemandeCarte.Statut.VALIDEE,
                    DemandeCarte.Statut.CONVERTIE,
                ),
            )
        total = queryset.count()
        avec_photo = queryset.exclude(personne__photographie="").count()
        valid_count = total_query.filter(
            statut__in=ExporterAttributionsView.statuts_exportables,
            demande_origine__statut__in=(
                DemandeCarte.Statut.VALIDEE,
                DemandeCarte.Statut.CONVERTIE,
            ),
        ).count()
        incomplets = 0
        anomalies = []
        cards = queryset.select_related("demande_origine", "type_carte")
        for card in cards.iterator():
            required_fields = list(card.type_carte.champs.filter(
                actif=True,
                obligatoire=True,
            ).values("code", "libelle"))
            data = card.demande_origine.informations_specifiques
            missing = [
                field["libelle"]
                for field in required_fields
                if data.get(field["code"]) in (None, "", [])
            ]
            if missing:
                incomplets += 1
                if len(anomalies) < 50:
                    anomalies.append({
                        "type": "DOSSIER_INCOMPLET",
                        "reference": card.reference,
                        "identifiant_interne": card.personne.identifiant_interne,
                        "details": ", ".join(missing),
                    })
            if not card.personne.photographie and len(anomalies) < 50:
                anomalies.append({
                    "type": "PHOTO_MANQUANTE",
                    "reference": card.reference,
                    "identifiant_interne": card.personne.identifiant_interne,
                    "details": "Aucune photographie n’est enregistrée.",
                })
        doublons = (
            queryset.values("personne_id")
            .annotate(nombre=Count("id"))
            .filter(nombre__gt=1)
            .count()
        )
        doublons_liste = list(
            queryset.values("personne_id")
            .annotate(nombre=Count("id"))
            .filter(nombre__gt=1)
            .values_list("personne_id", flat=True)[:50]
        )
        for carte in queryset.filter(personne_id__in=doublons_liste).select_related(
            "personne"
        )[:50]:
            if len(anomalies) >= 50:
                break
            anomalies.append({
                "type": "DOUBLON_POTENTIEL",
                "reference": carte.reference,
                "identifiant_interne": carte.personne.identifiant_interne,
                "details": "Plusieurs attributions existent pour cette personne.",
            })
        return Response({
            "nombre_selectionne": total,
            "nombre_dossiers": total,
            "nombre_personnes": queryset.values("personne_id").distinct().count(),
            "nombre_dossiers_valides": valid_count,
            "photographies_disponibles": avec_photo,
            "photographies_manquantes": total - avec_photo,
            "dossiers_incomplets": incomplets,
            "doublons_potentiels": doublons,
            "anomalies": anomalies,
            "anomalies_limitees": len(anomalies) >= 50,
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
