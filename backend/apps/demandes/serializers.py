from datetime import date
from decimal import Decimal, InvalidOperation
from types import SimpleNamespace

from django.db.models import Q
from rest_framework import serializers

from apps.accounts.models import User
from apps.campagnes.services import structures_autorisees_pour_campagne
from apps.personnes.access import personnes_accessibles_par_agent
from apps.types_cartes.models import ChampCarte
from .models import DemandeCarte, DocumentDemande


class DocumentDemandeSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentDemande
        fields = ("id", "demande", "champ_code", "fichier", "libelle", "ajoute_le")
        read_only_fields = ("id", "ajoute_le")

    def validate(self, valeurs):
        fichier = valeurs.get("fichier")
        demande = valeurs.get("demande", getattr(self.instance, "demande", None))
        if (
            self.instance
            and "demande" in valeurs
            and valeurs["demande"].pk != self.instance.demande_id
        ):
            raise serializers.ValidationError({
                "demande": "Un document ne peut pas être déplacé vers un autre dossier.",
            })
        champ_code = valeurs.get("champ_code", "").strip()
        extensions = {".pdf", ".jpg", ".jpeg", ".png"}
        extension = fichier.name.lower().rsplit(".", 1)[-1] if fichier and "." in fichier.name else ""
        if not fichier or f".{extension}" not in extensions:
            raise serializers.ValidationError({
                "fichier": "Formats autorisés : PDF, JPEG ou PNG.",
            })
        max_size = 10 * 1024 * 1024
        if champ_code:
            champ = demande.type_carte.champs.filter(
                code=champ_code,
                actif=True,
                type_champ__in=(
                    ChampCarte.TypeChamp.PHOTO,
                    ChampCarte.TypeChamp.FICHIER,
                ),
            ).first()
            if not champ:
                raise serializers.ValidationError({
                    "champ_code": "Ce champ fichier n'est pas configuré pour le type de carte.",
                })
            if champ.type_champ == ChampCarte.TypeChamp.PHOTO and extension not in {
                "jpg",
                "jpeg",
                "png",
            }:
                raise serializers.ValidationError({
                    "fichier": "Une photographie doit être au format JPEG ou PNG.",
                })
            if champ.type_champ == ChampCarte.TypeChamp.PHOTO:
                max_size = 5 * 1024 * 1024
        if fichier.size > max_size:
            raise serializers.ValidationError({
                "fichier": f"La taille maximale est de {max_size // (1024 * 1024)} Mo.",
            })
        return valeurs


class DemandeCarteSerializer(serializers.ModelSerializer):
    documents = DocumentDemandeSerializer(many=True, read_only=True)
    personne_resume = serializers.SerializerMethodField()

    class Meta:
        model = DemandeCarte
        fields = (
            "id",
            "reference",
            "personne",
            "personne_resume",
            "type_carte",
            "campagne",
            "origine",
            "motif",
            "agent_responsable",
            "source_collecte",
            "informations_specifiques",
            "confirmation_personne",
            "statut",
            "motif_refus",
            "date_demande",
            "documents",
            "cree_le",
            "modifie_le",
        )
        read_only_fields = (
            "id",
            "reference",
            "agent_responsable",
            "source_collecte",
            "cree_le",
            "modifie_le",
        )

    def get_personne_resume(self, instance):
        personne = instance.personne
        return {
            "id": personne.pk,
            "identifiant_interne": personne.identifiant_interne,
            "nom": personne.nom,
            "prenoms": personne.prenoms,
            "photographie": personne.photographie.url if personne.photographie else None,
        }

    def validate(self, valeurs):
        type_carte = valeurs.get(
            "type_carte",
            getattr(self.instance, "type_carte", None),
        )
        campagne = valeurs.get(
            "campagne",
            getattr(self.instance, "campagne", None),
        )
        personne = valeurs.get(
            "personne",
            getattr(self.instance, "personne", None),
        )
        motif = valeurs.get(
            "motif",
            getattr(self.instance, "motif", None),
        )
        snapshot = campagne.formulaire_snapshot if campagne else {}
        snapshot_type = {}
        if snapshot:
            if not isinstance(snapshot, dict):
                raise serializers.ValidationError(
                    {"campagne": "Le snapshot de la campagne est invalide."},
                    code="campaign_snapshot_type_mismatch",
                )
            snapshot_type = snapshot.get("type_carte")
            snapshot_champs = snapshot.get("champs")
            if (
                not isinstance(snapshot_type, dict)
                or snapshot_type.get("id") != campagne.type_carte_id
                or snapshot_type.get("id") != getattr(type_carte, "pk", None)
                or not isinstance(snapshot_champs, list)
            ):
                raise serializers.ValidationError(
                    {"type_carte": "Le formulaire figé de la campagne est invalide ou incompatible."},
                    code="campaign_snapshot_type_mismatch",
                )
        utilisateur = self.context["request"].user
        if utilisateur.is_authenticated and utilisateur.role == User.Role.AGENT:
            if self.instance:
                champs_modifiables = {"statut", "informations_specifiques"}
                champs_interdits = set(valeurs) - champs_modifiables
                if champs_interdits:
                    raise serializers.ValidationError({
                        "non_field_errors": (
                            "Un agent peut uniquement corriger les informations "
                            "spécifiques d’un dossier et le renvoyer."
                        ),
                    })
            if not campagne or not campagne.affectations.filter(agent=utilisateur).exists():
                raise serializers.ValidationError({
                    "campagne": "Vous n’êtes pas affecté à cette campagne.",
                })
            if personne and not personnes_accessibles_par_agent(
                utilisateur,
                campagne,
            ).filter(pk=personne.pk).exists():
                raise serializers.ValidationError({
                    "personne": "Cette personne n'est pas accessible dans cette campagne.",
                })
            if self.instance and self.instance.statut != DemandeCarte.Statut.A_CORRIGER:
                raise serializers.ValidationError({
                    "statut": "Seuls vos dossiers à corriger peuvent être renvoyés.",
                })
            statut_cible = valeurs.get("statut")
            if statut_cible and statut_cible not in {
                DemandeCarte.Statut.SOUMISE,
                DemandeCarte.Statut.EN_ATTENTE_CONTROLE,
            }:
                raise serializers.ValidationError({
                    "statut": "Un agent ne peut pas valider ni refuser un dossier.",
                })
        if (
            campagne
            and personne
            and motif == DemandeCarte.Motif.PREMIERE_DELIVRANCE
            and not getattr(self, "instance", None)
        ):
            if DemandeCarte.objects.filter(
                campagne=campagne,
                personne=personne,
                motif=DemandeCarte.Motif.PREMIERE_DELIVRANCE,
            ).exclude(statut__in=(DemandeCarte.Statut.ANNULEE, DemandeCarte.Statut.REFUSEE)).exists():
                raise serializers.ValidationError(
                    {
                        "non_field_errors": (
                            "Un dossier ordinaire existe déjà pour cette personne "
                            "dans cette campagne."
                        ),
                    },
                    code="duplicate_request",
                )
        informations = valeurs.get(
            "informations_specifiques",
            getattr(self.instance, "informations_specifiques", {}),
        )
        if not isinstance(informations, dict):
            raise serializers.ValidationError({
                "informations_specifiques": "Les informations spécifiques doivent être un objet.",
            })
        snapshot_champs = snapshot.get("champs") if isinstance(snapshot, dict) else None
        if snapshot and isinstance(snapshot_champs, list):
            champs = {
                champ["code"]: SimpleNamespace(**champ)
                for champ in snapshot_champs
                if isinstance(champ, dict) and champ.get("code")
            }
        else:
            champs = {
                champ.code: champ
                for champ in type_carte.champs.filter(actif=True)
            } if type_carte else {}

        structures_autorisees = None
        if campagne:
            structures_autorisees = set(
                structures_autorisees_pour_campagne(campagne).values_list(
                    "pk",
                    flat=True,
                )
            )
        erreurs = {}

        for code in informations.keys() - champs.keys():
            erreurs[code] = "Ce champ n'est pas configuré pour ce type de carte."

        for code, champ in champs.items():
            valeur = informations.get(code)
            if valeur in (None, ""):
                if champ.obligatoire:
                    erreurs[code] = "Ce champ est obligatoire."
                continue

            if champ.type_champ in (
                ChampCarte.TypeChamp.TEXTE,
                ChampCarte.TypeChamp.TEXTE_LONG,
                ChampCarte.TypeChamp.TELEPHONE,
                ChampCarte.TypeChamp.EMAIL,
                ChampCarte.TypeChamp.MATRICULE,
            ):
                if not isinstance(valeur, str):
                    erreurs[code] = "Saisissez une valeur textuelle."
                    continue
                if champ.longueur_minimale and len(valeur) < champ.longueur_minimale:
                    erreurs[code] = f"La longueur minimale est de {champ.longueur_minimale} caractères."
                if champ.longueur_maximale and len(valeur) > champ.longueur_maximale:
                    erreurs[code] = f"La longueur maximale est de {champ.longueur_maximale} caractères."
                if champ.type_champ == ChampCarte.TypeChamp.EMAIL:
                    try:
                        serializers.EmailField().run_validation(valeur)
                    except serializers.ValidationError:
                        erreurs[code] = "Saisissez une adresse e-mail valide."
            elif champ.type_champ in (
                ChampCarte.TypeChamp.NOMBRE,
                ChampCarte.TypeChamp.NOMBRE_DECIMAL,
            ):
                if isinstance(valeur, bool):
                    erreurs[code] = "Saisissez une valeur numérique."
                else:
                    try:
                        nombre = Decimal(str(valeur))
                    except (InvalidOperation, ValueError):
                        erreurs[code] = "Saisissez une valeur numérique."
                    else:
                        if not nombre.is_finite():
                            erreurs[code] = "Saisissez une valeur numérique finie."
                        elif (
                            champ.type_champ == ChampCarte.TypeChamp.NOMBRE
                            and nombre != nombre.to_integral_value()
                        ):
                            erreurs[code] = "Saisissez un nombre entier."
            elif champ.type_champ == ChampCarte.TypeChamp.DATE:
                if not isinstance(valeur, str):
                    erreurs[code] = "Saisissez une date au format AAAA-MM-JJ."
                else:
                    try:
                        date.fromisoformat(valeur)
                    except ValueError:
                        erreurs[code] = "Saisissez une date au format AAAA-MM-JJ."
            elif champ.type_champ == ChampCarte.TypeChamp.LISTE:
                if valeur not in champ.options:
                    erreurs[code] = "Choisissez une option de la liste."
            elif champ.type_champ == ChampCarte.TypeChamp.CHOIX_UNIQUE:
                if valeur not in champ.options:
                    erreurs[code] = "Choisissez une seule option valide."
            elif champ.type_champ == ChampCarte.TypeChamp.CHOIX_MULTIPLE:
                if not isinstance(valeur, list) or any(
                    option not in champ.options for option in valeur
                ):
                    erreurs[code] = "Choisissez uniquement des options valides."
            elif champ.type_champ == ChampCarte.TypeChamp.BOOLEEN:
                if not isinstance(valeur, bool):
                    erreurs[code] = "Choisissez Oui ou Non."
            elif champ.type_champ in (
                ChampCarte.TypeChamp.PHOTO,
                ChampCarte.TypeChamp.FICHIER,
            ):
                if not isinstance(valeur, str) or not valeur.strip():
                    erreurs[code] = "Ajoutez le fichier demandé."
            elif champ.type_champ == ChampCarte.TypeChamp.STRUCTURE:
                try:
                    identifiant = int(valeur)
                except (TypeError, ValueError):
                    erreurs[code] = "Sélectionnez une structure valide."
                else:
                    from apps.structures.models import Structure

                    structures = Structure.objects.filter(active=True).filter(
                        Q(type_carte__isnull=True) | Q(type_carte=type_carte)
                    )
                    if structures_autorisees is not None:
                        structures = structures.filter(pk__in=structures_autorisees)
                    structure = structures.filter(pk=identifiant).first()
                    if not structure:
                        if structures_autorisees is not None:
                            raise serializers.ValidationError(
                                {
                                    "informations_specifiques": {
                                        code: "Cette structure n'est pas autorisée pour la campagne."
                                    },
                                },
                                code="unauthorized_structure",
                            )
                        erreurs[code] = "Sélectionnez une structure active configurée pour ce type de carte."
                    elif (
                        champ.type_structure
                        and structure.type_structure != champ.type_structure
                    ):
                        erreurs[code] = "Sélectionnez une structure du type attendu."

        if erreurs:
            raise serializers.ValidationError({
                "informations_specifiques": erreurs,
            })

        photo_obligatoire = any(
            champ.type_champ == ChampCarte.TypeChamp.PHOTO and champ.obligatoire
            for champ in champs.values()
        ) or (
            snapshot_type.get("photographie_obligatoire", False)
            if snapshot
            else bool(type_carte and type_carte.photographie_obligatoire)
        )
        if photo_obligatoire:
            photo = getattr(personne, "photographie", None)
            if not photo or not photo.name or not photo.storage.exists(photo.name):
                raise serializers.ValidationError(
                    {
                        "personne": (
                            "La photographie obligatoire doit être synchronisée "
                            "avant l'envoi de la demande."
                        ),
                    },
                    code="required_photo_missing",
                )

        statut = valeurs.get("statut", getattr(self.instance, "statut", None))
        motif_refus = valeurs.get(
            "motif_refus",
            getattr(self.instance, "motif_refus", ""),
        )
        if statut == DemandeCarte.Statut.REFUSEE and not motif_refus.strip():
            raise serializers.ValidationError({
                "motif_refus": "Un motif est obligatoire lorsqu'une demande est refusée.",
            })
        return valeurs

    def create(self, validated_data):
        utilisateur = self.context["request"].user
        validated_data["agent_responsable"] = (
            utilisateur if utilisateur.is_authenticated else None
        )

        if (
            utilisateur.is_authenticated
            and utilisateur.role == User.Role.AGENT
            and "statut" not in self.initial_data
        ):
            validated_data["statut"] = DemandeCarte.Statut.SOUMISE

        return super().create(validated_data)
