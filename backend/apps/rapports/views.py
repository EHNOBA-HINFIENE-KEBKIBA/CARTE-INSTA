from datetime import datetime
from datetime import date
from io import BytesIO
from xml.sax.saxutils import escape

from django.http import HttpResponse
from django.db.models import Count, Q
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attributions.models import Attribution
from apps.accounts.models import User
from apps.campagnes.models import Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.structures.models import Appartenance, Structure
from apps.types_cartes.models import TypeCarte
from apps.validation.models import CorrectionDemande


class TableauDeBordView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        demandes = DemandeCarte.objects.all()
        campagnes = Campagne.objects.all()
        campagne_id = request.query_params.get("campagne")
        type_carte_id = request.query_params.get("type_carte")
        statut = request.query_params.get("statut")
        source = request.query_params.get("source")
        agent_id = request.query_params.get("agent")
        structure_id = request.query_params.get("structure")
        date_debut = request.query_params.get("date_debut")
        date_fin = request.query_params.get("date_fin")
        identifiers = {
            "campagne": campagne_id,
            "type_carte": type_carte_id,
            "agent": agent_id,
            "structure": structure_id,
        }
        for field, value in identifiers.items():
            if value and (not value.isdigit() or int(value) < 1):
                raise ValidationError({field: "Un identifiant positif est attendu."})
        if statut and statut not in DemandeCarte.Statut.values:
            raise ValidationError({"statut": "Statut de recensement invalide."})
        if source and source not in DemandeCarte.SourceCollecte.values:
            raise ValidationError({"source": "Source de collecte invalide."})
        for field, value in (("date_debut", date_debut), ("date_fin", date_fin)):
            if value:
                try:
                    date.fromisoformat(value)
                except ValueError as erreur:
                    raise ValidationError({
                        field: "Une date au format AAAA-MM-JJ est attendue."
                    }) from erreur
        if date_debut and date_fin and date_fin < date_debut:
            raise ValidationError({
                "date_fin": "La date de fin ne peut pas précéder la date de début."
            })
        filtre_actif = any((
            campagne_id,
            type_carte_id,
            statut,
            source,
            agent_id,
            structure_id,
            date_debut,
            date_fin,
        ))

        if campagne_id:
            demandes = demandes.filter(campagne_id=campagne_id)
        if type_carte_id:
            demandes = demandes.filter(type_carte_id=type_carte_id)
        if statut:
            demandes = demandes.filter(statut=statut)
        if source:
            demandes = demandes.filter(source_collecte=source)
        if agent_id:
            demandes = demandes.filter(agent_responsable_id=agent_id)
        if structure_id:
            demandes = demandes.filter(
                personne__appartenances__structure_id=structure_id
            ).distinct()
        if date_debut:
            demandes = demandes.filter(date_demande__gte=date_debut)
        if date_fin:
            demandes = demandes.filter(date_demande__lte=date_fin)

        demandes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in demandes.values("statut").annotate(
                nombre=Count("id")
            )
        }
        attributions = Attribution.objects.filter(demande_origine__in=demandes)
        cartes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in attributions.values("statut").annotate(
                nombre=Count("id")
            )
        }
        campagnes_filtrees = Campagne.objects.all()
        if campagne_id:
            campagnes_filtrees = campagnes_filtrees.filter(pk=campagne_id)
        if type_carte_id:
            campagnes_filtrees = campagnes_filtrees.filter(type_carte_id=type_carte_id)
        campagnes_par_statut = {
            ligne["statut"]: ligne["nombre"]
            for ligne in campagnes_filtrees.values("statut").annotate(
                nombre=Count("id")
            )
        }
        par_campagne = list(
            demandes.values("campagne_id", "campagne__nom")
            .annotate(nombre=Count("id"))
            .order_by("campagne__nom")
        )
        par_type_carte = list(
            demandes.values("type_carte_id", "type_carte__nom")
            .annotate(nombre=Count("id"))
            .order_by("type_carte__nom")
        )
        par_source = list(
            demandes.values("source_collecte")
            .annotate(nombre=Count("id"))
            .order_by("source_collecte")
        )
        par_jour = list(
            demandes.values("date_demande")
            .annotate(nombre=Count("id"))
            .order_by("date_demande")
        )
        par_structure = list(
            demandes.values(
                "personne__appartenances__structure_id",
                "personne__appartenances__structure__nom",
            )
            .exclude(personne__appartenances__structure_id__isnull=True)
            .annotate(nombre=Count("id", distinct=True))
            .order_by("personne__appartenances__structure__nom")
        )
        par_agent = list(
            demandes.values(
                "agent_responsable_id",
                "agent_responsable__first_name",
                "agent_responsable__last_name",
                "agent_responsable__email",
            )
            .exclude(agent_responsable_id__isnull=True)
            .annotate(nombre=Count("id"))
            .order_by("agent_responsable__last_name", "agent_responsable__first_name")
        )
        doublons_potentiels = (
            demandes.values("personne_id")
            .annotate(nombre=Count("id"))
            .filter(nombre__gt=1)
            .count()
        )
        corrections_effectuees = CorrectionDemande.objects.filter(
            demande__in=demandes,
            resolue=True,
        ).count()
        return Response({
            "total_personnes": (
                demandes.values("personne_id").distinct().count()
                if filtre_actif
                else Personne.objects.count()
            ),
            "total_demandes": demandes.count(),
            "demandes_par_statut": demandes_par_statut,
            "total_attributions": attributions.count(),
            "attributions_par_statut": cartes_par_statut,
            "campagnes_par_statut": campagnes_par_statut,
            "recensements_par_campagne": par_campagne,
            "recensements_par_type_carte": par_type_carte,
            "recensements_par_source": par_source,
            "evolution_journaliere": par_jour,
            "recensements_par_structure": par_structure,
            "recensements_par_agent": par_agent,
            "doublons_potentiels": doublons_potentiels,
            "corrections_effectuees": corrections_effectuees,
        })


class RapportExportView(APIView):
    permission_classes = (IsAuthenticated,)
    criteres = (
        "campagne",
        "type_carte",
        "structure",
        "statut",
        "source",
        "agent",
        "date_debut",
        "date_fin",
    )

    def get(self, request):
        if request.user.role not in (
            User.Role.SUPER_ADMIN,
            User.Role.ADMIN,
            User.Role.CONTROLEUR,
            User.Role.RESPONSABLE_PRODUCTION,
        ):
            raise PermissionDenied("Vous ne pouvez pas générer les rapports.")
        format_fichier = request.query_params.get("format", "xlsx").lower()
        if format_fichier not in ("xlsx", "pdf"):
            raise ValidationError({"format": "Choisissez le format PDF ou XLSX."})

        data = TableauDeBordView().get(request).data
        generated_at = datetime.now().astimezone()
        if format_fichier == "xlsx":
            content = self._xlsx(data, request, generated_at)
            content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        else:
            content = self._pdf(data, request, generated_at)
            content_type = "application/pdf"

        response = HttpResponse(content, content_type=content_type)
        response["Content-Disposition"] = (
            f'attachment; filename="rapport-insta-{generated_at:%Y%m%d-%H%M%S}.{format_fichier}"'
        )
        return response

    @classmethod
    def _xlsx(cls, data, request, generated_at):
        from openpyxl import Workbook

        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Synthèse"
        sheet.append(["Rapport CARTE-INSTA"])
        sheet.append(["Produit le", generated_at.isoformat(timespec="minutes")])
        sheet.append(["Critères appliqués"])
        for key in cls.criteres:
            value = request.query_params.get(key)
            if value:
                sheet.append([key.replace("_", " ").capitalize(), value])
        sheet.append([])
        for title, key, label_key, count_key in cls._sections():
            sheet.append([title])
            sheet.append([cls._header_label(label_key), "Nombre"])
            for row in cls._rows(data, key, label_key, count_key):
                label = row.get(label_key) or "Non renseigné"
                sheet.append([label, row.get(count_key, 0)])
            sheet.append([])
        sheet.append(["Indicateurs"])
        for label, key in (
            ("Personnes uniques", "total_personnes"),
            ("Recensements", "total_demandes"),
            ("Doublons potentiels", "doublons_potentiels"),
            ("Corrections effectuées", "corrections_effectuees"),
        ):
            sheet.append([label, data.get(key, 0)])
        output = BytesIO()
        workbook.save(output)
        return output.getvalue()

    @classmethod
    def _pdf(cls, data, request, generated_at):
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        output = BytesIO()
        document = SimpleDocTemplate(output, pagesize=landscape(A4))
        styles = getSampleStyleSheet()
        story = [
            Paragraph("Rapport CARTE-INSTA", styles["Title"]),
            Paragraph(
                f"Produit le {generated_at:%d/%m/%Y à %H:%M}",
                styles["Normal"],
            ),
            Spacer(1, 10),
            Paragraph("Critères appliqués", styles["Heading2"]),
        ]
        applied = [
            [key.replace("_", " ").capitalize(), escape(request.query_params.get(key, ""))]
            for key in cls.criteres
            if request.query_params.get(key)
        ]
        story.append(Table([["Critère", "Valeur"], *applied] if applied else [
            ["Critère", "Valeur"],
            ["Aucun filtre", "Toutes les données accessibles"],
        ]))
        for title, key, label_key, count_key in cls._sections():
            rows = [
                [
                    escape(str(row.get(label_key) or "Non renseigné")),
                    str(row.get(count_key, 0)),
                ]
                for row in cls._rows(data, key, label_key, count_key)
            ]
            story.extend([
                Spacer(1, 10),
                Paragraph(title, styles["Heading2"]),
                Table(
                    [["Élément", "Nombre"], *rows]
                    if rows else [["Élément", "Nombre"], ["Aucune donnée", "0"]]
                ),
            ])
        summary = Table([
            ["Indicateur", "Nombre"],
            ["Personnes uniques", str(data.get("total_personnes", 0))],
            ["Recensements", str(data.get("total_demandes", 0))],
            ["Doublons potentiels", str(data.get("doublons_potentiels", 0))],
            ["Corrections effectuées", str(data.get("corrections_effectuees", 0))],
        ])
        story.extend([Spacer(1, 10), summary])
        for table in (item for item in story if isinstance(item, Table)):
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#24456b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]))
        document.build(story)
        return output.getvalue()

    @staticmethod
    def _sections():
        return (
            ("Recensements par campagne", "recensements_par_campagne", "campagne__nom", "nombre"),
            ("Recensements par type de carte", "recensements_par_type_carte", "type_carte__nom", "nombre"),
            ("Recensements par source", "recensements_par_source", "source_collecte", "nombre"),
            ("Recensements par structure", "recensements_par_structure", "personne__appartenances__structure__nom", "nombre"),
            ("Activité des agents", "recensements_par_agent", "agent_responsable__email", "nombre"),
            ("Évolution journalière", "evolution_journaliere", "date_demande", "nombre"),
            ("Dossiers par statut", "demandes_par_statut", "statut", "nombre"),
            ("Production par statut", "attributions_par_statut", "statut", "nombre"),
        )

    @staticmethod
    def _header_label(key):
        labels = {
            "campagne__nom": "Campagne",
            "type_carte__nom": "Type de carte",
            "source_collecte": "Source",
            "personne__appartenances__structure__nom": "Structure",
            "agent_responsable__email": "Agent",
            "date_demande": "Date",
            "statut": "Statut",
        }
        return labels.get(key, key.replace("_", " ").capitalize())

    @staticmethod
    def _rows(data, key, label_key, count_key):
        values = data.get(key, [])
        if isinstance(values, dict):
            return [
                {label_key: label, count_key: count}
                for label, count in values.items()
            ]
        return values


class VueCentraliseeView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        type_carte_id = request.query_params.get("type_carte")
        campagne_id = request.query_params.get("campagne")
        statut = request.query_params.get("statut")
        if statut and statut not in DemandeCarte.Statut.values:
            raise ValidationError({"statut": "Statut de recensement invalide."})

        structures = Structure.objects.filter(active=True)
        if type_carte_id:
            structures = structures.filter(
                type_carte_id=type_carte_id
            )
        if campagne_id:
            campagne = Campagne.objects.filter(pk=campagne_id).first()
            if campagne:
                autorises = list(
                    campagne.elements_structure_autorises.values_list(
                        "structure_id",
                        flat=True,
                    )
                )
                if autorises:
                    structures = structures.filter(pk__in=autorises)
        recherche = request.query_params.get("recherche", "").strip()
        if recherche:
            structures = structures.filter(
                Q(nom__icontains=recherche) | Q(code__icontains=recherche)
            )

        demandes = DemandeCarte.objects.all()
        if campagne_id:
            demandes = demandes.filter(campagne_id=campagne_id)
        if type_carte_id:
            demandes = demandes.filter(type_carte_id=type_carte_id)
        if statut:
            demandes = demandes.filter(statut=statut)

        nodes = []
        for structure in structures.select_related("structure_parente").order_by("nom"):
            descendants = set()
            pending = [structure.pk]
            while pending:
                parent_id = pending.pop()
                if parent_id in descendants:
                    continue
                descendants.add(parent_id)
                pending.extend(
                    Structure.objects.filter(
                        structure_parente_id=parent_id,
                        active=True,
                    ).values_list("id", flat=True)
                )

            personne_ids = list(
                Appartenance.objects.filter(
                    structure_id__in=descendants,
                    active=True,
                ).values_list("personne_id", flat=True)
            )
            recensements = demandes.filter(personne_id__in=personne_ids)
            nodes.append({
                "id": structure.pk,
                "nom": structure.nom,
                "code": structure.code,
                "type_structure": structure.type_structure,
                "structure_parente": structure.structure_parente_id,
                "nombre_personnes": len(set(personne_ids)),
                "nombre_recensements": recensements.count(),
                "nombre_valides": recensements.filter(
                    statut__in=(
                        DemandeCarte.Statut.VALIDEE,
                        DemandeCarte.Statut.CONVERTIE,
                    )
                ).count(),
                "nombre_attente": recensements.filter(
                    statut__in=(
                        DemandeCarte.Statut.SOUMISE,
                        DemandeCarte.Statut.EN_ATTENTE_CONTROLE,
                        DemandeCarte.Statut.CONTROLEE,
                        DemandeCarte.Statut.EN_ATTENTE_VALIDATION,
                    )
                ).count(),
                "nombre_a_corriger": recensements.filter(
                    statut=DemandeCarte.Statut.A_CORRIGER
                ).count(),
            })

        return Response({
            "type_carte": int(type_carte_id) if type_carte_id else None,
            "campagne": int(campagne_id) if campagne_id else None,
            "structures": nodes,
        })
