from datetime import date, datetime
from contextlib import closing
from io import BytesIO
from pathlib import Path
from zipfile import BadZipFile

from django.core.validators import validate_email
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.http import HttpResponse
from django.utils import timezone
from openpyxl import Workbook, load_workbook
from openpyxl.utils.exceptions import InvalidFileException
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.personnes.models import (
    HistoriquePersonne,
    IdentifiantPersonne,
    Personne,
)
from .models import ImportationPersonnes
from .permissions import PeutImporter


ENTETES_MODELE = (
    "nom",
    "prenoms",
    "sexe",
    "date_naissance",
    "lieu_naissance",
    "nationalite",
    "telephone",
    "email",
    "matricule_etudiant",
)
TAILLE_MAXIMALE = 10 * 1024 * 1024
NOMBRE_MAXIMAL_LIGNES = 5000


class ModeleImportationView(APIView):
    permission_classes = (PeutImporter,)

    def get(self, request):
        classeur = Workbook()
        feuille = classeur.active
        feuille.title = "Personnes"
        feuille.append(ENTETES_MODELE)
        tampon = BytesIO()
        classeur.save(tampon)
        reponse = HttpResponse(
            tampon.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        reponse["Content-Disposition"] = 'attachment; filename="modele_personnes.xlsx"'
        return reponse


class ApercuImportationView(APIView):
    permission_classes = (PeutImporter,)

    def post(self, request):
        fichier = request.FILES.get("fichier")
        if not fichier:
            raise ValidationError({"fichier": "Un fichier Excel est obligatoire."})
        if Path(fichier.name).suffix.lower() != ".xlsx":
            raise ValidationError({"fichier": "Le fichier doit être au format .xlsx."})
        if fichier.size > TAILLE_MAXIMALE:
            raise ValidationError({"fichier": "La taille maximale est de 10 Mo."})

        try:
            classeur = load_workbook(fichier, read_only=True, data_only=True)
        except (BadZipFile, InvalidFileException, OSError, ValueError) as erreur:
            raise ValidationError({"fichier": "Le fichier Excel est illisible."}) from erreur

        with closing(classeur):
            feuille = classeur.active
            iterator = feuille.iter_rows(values_only=True)
            entetes_recue = next(iterator, None)
            if not entetes_recue:
                raise ValidationError({"fichier": "Le fichier ne contient pas d'en-tête."})
            entetes = [str(valeur or "").strip().lower() for valeur in entetes_recue]
            if any(not entete for entete in entetes):
                raise ValidationError({"fichier": "Chaque colonne doit avoir un en-tête."})
            if len(entetes) != len(set(entetes)):
                raise ValidationError({"fichier": "Le fichier contient des colonnes en double."})
            manquantes = {"nom", "prenoms"} - set(entetes)
            inconnues = set(entetes) - set(ENTETES_MODELE)
            if manquantes or inconnues:
                raise ValidationError({
                    "colonnes": {
                        "manquantes": sorted(manquantes),
                        "inconnues": sorted(inconnues),
                    },
                })

            lignes = []
            erreurs = []
            avertissements = []
            matricules_vus = set()
            for numero_ligne, valeurs in enumerate(iterator, start=2):
                if numero_ligne > NOMBRE_MAXIMAL_LIGNES + 1:
                    raise ValidationError({
                        "fichier": f"Le fichier dépasse {NOMBRE_MAXIMAL_LIGNES} lignes.",
                    })
                ligne = {
                    entete: self._normaliser(valeur)
                    for entete, valeur in zip(entetes, valeurs)
                    if entete
                }
                if not any(valeur not in ("", None) for valeur in ligne.values()):
                    continue
                if not ligne.get("nom") or not ligne.get("prenoms"):
                    erreurs.append({
                        "ligne": numero_ligne,
                        "message": "Le nom et les prénoms sont obligatoires.",
                    })
                    continue
                sexe = ligne.get("sexe")
                if sexe and sexe not in {"HOMME", "FEMME", "AUTRE"}:
                    erreurs.append({
                        "ligne": numero_ligne,
                        "champ": "sexe",
                        "message": "Valeur invalide. Choisissez HOMME, FEMME ou AUTRE.",
                    })
                    continue
                email = ligne.get("email")
                if email:
                    try:
                        validate_email(email)
                    except DjangoValidationError:
                        erreurs.append({
                            "ligne": numero_ligne,
                            "champ": "email",
                            "message": "Adresse électronique invalide.",
                        })
                        continue

                date_naissance = ligne.get("date_naissance")
                if date_naissance:
                    try:
                        ligne["date_naissance"] = date.fromisoformat(date_naissance).isoformat()
                    except ValueError:
                        erreurs.append({
                            "ligne": numero_ligne,
                            "champ": "date_naissance",
                            "message": "Date invalide, format ISO AAAA-MM-JJ attendu.",
                        })
                        continue

                matricule = ligne.get("matricule_etudiant")
                if matricule:
                    if matricule in matricules_vus or IdentifiantPersonne.objects.filter(
                        type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
                        valeur=matricule,
                    ).exists():
                        erreurs.append({
                            "ligne": numero_ligne,
                            "champ": "matricule_etudiant",
                            "message": "Ce matricule existe déjà.",
                        })
                        continue
                    matricules_vus.add(matricule)

                if Personne.objects.filter(
                    nom__iexact=ligne["nom"],
                    prenoms__iexact=ligne["prenoms"],
                ).exists():
                    avertissements.append({
                        "ligne": numero_ligne,
                        "message": "Une personne porte déjà ce nom et ces prénoms; vérifiez qu'il ne s'agit pas d'un doublon.",
                    })
                lignes.append(ligne)

        importation = ImportationPersonnes.objects.create(
            fichier_source=Path(fichier.name).name[:255],
            utilisateur=request.user,
            lignes=lignes,
            erreurs=erreurs,
            avertissements=avertissements,
        )
        return Response(
            {
                "id": importation.pk,
                "fichier": importation.fichier_source,
                "nombre_lignes": len(lignes),
                "erreurs": erreurs,
                "avertissements": avertissements,
                "confirmation_possible": not erreurs and bool(lignes),
            },
            status=status.HTTP_201_CREATED,
        )

    @staticmethod
    def _normaliser(valeur):
        if valeur is None:
            return ""
        if isinstance(valeur, (datetime, date)):
            return valeur.date().isoformat() if isinstance(valeur, datetime) else valeur.isoformat()
        return str(valeur).strip()


class ConfirmerImportationView(APIView):
    permission_classes = (PeutImporter,)

    def post(self, request, pk):
        try:
            with transaction.atomic():
                importation = ImportationPersonnes.objects.select_for_update().filter(
                    pk=pk,
                    utilisateur=request.user,
                ).first()
                if importation is None:
                    raise NotFound("Importation introuvable.")
                if importation.statut != ImportationPersonnes.Statut.PRETE:
                    raise ValidationError({
                        "importation": "Cette importation a déjà été confirmée.",
                    })
                if importation.erreurs or not importation.lignes:
                    raise ValidationError({
                        "importation": "Corrigez les erreurs ou ajoutez des lignes avant de confirmer.",
                    })

                personnes_creees = 0
                for ligne in importation.lignes:
                    matricule = ligne.pop("matricule_etudiant", "")
                    date_naissance = ligne.pop("date_naissance", "")
                    valeurs_personne = {
                        cle: valeur
                        for cle, valeur in ligne.items()
                        if cle in {
                            "nom", "prenoms", "sexe", "lieu_naissance",
                            "nationalite", "telephone", "email",
                        }
                    }
                    if date_naissance:
                        valeurs_personne["date_naissance"] = date_naissance
                    personne = Personne.objects.create(**valeurs_personne)
                    if matricule:
                        IdentifiantPersonne.objects.create(
                            personne=personne,
                            type_identifiant=IdentifiantPersonne.Type.MATRICE_ETUDIANT,
                            valeur=matricule,
                        )
                    HistoriquePersonne.objects.create(
                        personne=personne,
                        utilisateur=request.user,
                        action="IMPORTATION",
                        nouvelles_valeurs=valeurs_personne,
                        motif=f"Import Excel {importation.fichier_source}",
                    )
                    personnes_creees += 1
                importation.statut = ImportationPersonnes.Statut.TERMINEE
                importation.importe_le = timezone.now()
                importation.lignes = []
                importation.save(
                    update_fields=("statut", "importe_le", "lignes")
                )
        except IntegrityError as erreur:
            raise ValidationError({
                "importation": "Une donnée est devenue dupliquée depuis l'aperçu; aucun enregistrement n'a été importé.",
            }) from erreur

        return Response({"personnes_creees": personnes_creees})


class MesImportationsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        importations = ImportationPersonnes.objects.filter(
            utilisateur=request.user
        ).values(
            "id", "fichier_source", "statut", "erreurs",
            "avertissements", "cree_le", "importe_le",
        )
        return Response(list(importations))
