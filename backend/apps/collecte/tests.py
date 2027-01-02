import uuid
from io import BytesIO
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from PIL import Image

from apps.campagnes.models import AffectationCampagne, Campagne
from apps.demandes.models import DemandeCarte
from apps.personnes.models import Personne
from apps.types_cartes.models import TypeCarte
from .models import OperationSynchronisation


class SynchronisationApiTests(APITestCase):
    def setUp(self):
        self.agent = get_user_model().objects.create_user(
            email="collecte@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(self.agent)
        type_carte = TypeCarte.objects.create(nom="Étudiant", code="ETUDIANT")
        self.campagne = Campagne.objects.create(
            nom="Collecte",
            type_carte=type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        AffectationCampagne.objects.create(campagne=self.campagne, agent=self.agent)

    def test_recevoir_operation_hors_ligne(self):
        identifiant = uuid.uuid4()
        reponse = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(identifiant),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Ali", "prenoms": "Mina"},
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reponse.data["statut"], "RECUE")

    def test_rejouer_meme_operation_ne_cree_pas_de_doublon(self):
        identifiant = uuid.uuid4()
        donnees = {
            "identifiant_operation": str(identifiant),
            "campagne": self.campagne.pk,
            "type_operation": "PERSONNE",
            "donnees": {"nom": "Ali"},
        }
        premiere = self.client.post(
            reverse("synchronisation-list"), donnees, format="json"
        )
        deuxieme = self.client.post(
            reverse("synchronisation-list"), donnees, format="json"
        )
        self.assertEqual(premiere.data["id"], deuxieme.data["id"])
        self.assertEqual(OperationSynchronisation.objects.count(), 1)

    def test_reutiliser_uuid_avec_un_contenu_different_est_refuse(self):
        identifiant = uuid.uuid4()
        base = {
            "identifiant_operation": str(identifiant),
            "campagne": self.campagne.pk,
            "type_operation": "PERSONNE",
            "donnees": {"nom": "Ali"},
        }
        self.assertEqual(
            self.client.post(
                reverse("synchronisation-list"),
                base,
                format="json",
            ).status_code,
            status.HTTP_201_CREATED,
        )
        autre = {**base, "donnees": {"nom": "Mina"}}
        response = self.client.post(
            reverse("synchronisation-list"),
            autre,
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(OperationSynchronisation.objects.count(), 1)

    def test_identifiant_operation_est_obligatoire(self):
        response = self.client.post(
            reverse("synchronisation-list"),
            {
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Sans UUID"},
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("identifiant_operation", response.data)
        self.assertEqual(OperationSynchronisation.objects.count(), 0)

    def test_refuser_operation_dans_campagne_non_affectee(self):
        autre_agent = get_user_model().objects.create_user(
            email="autre@example.com",
            password="MotDePasseTresSolide!2026",
        )
        self.client.force_authenticate(autre_agent)
        reponse = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Ali"},
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(reponse.data["code"], "CAMPAGNE_NON_AUTORISEE")

    def test_traiter_operation_personne_et_rejouer_sans_doublon(self):
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Ali", "prenoms": "Mina"},
            },
            format="json",
        )
        url_traitement = reverse(
            "synchronisation-traiter",
            args=[reception.data["id"]],
        )
        premier_traitement = self.client.post(url_traitement, {}, format="json")
        second_traitement = self.client.post(url_traitement, {}, format="json")
        self.assertEqual(premier_traitement.status_code, status.HTTP_200_OK)
        self.assertEqual(
            premier_traitement.data["resultat_serveur"],
            second_traitement.data["resultat_serveur"],
        )
        self.assertEqual(Personne.objects.filter(nom="Ali").count(), 1)

    def test_traiter_operation_demande(self):
        personne_operation = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Adam", "prenoms": "Yara"},
            },
            format="json",
        )
        personne_reponse = self.client.post(
            reverse("synchronisation-traiter", args=[personne_operation.data["id"]]),
            {},
            format="json",
        )
        personne = Personne.objects.get(
            pk=personne_reponse.data["resultat_serveur"]["id"]
        )
        identifiant = uuid.uuid4()
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(identifiant),
                "campagne": self.campagne.pk,
                "type_operation": "DEMANDE",
                "donnees": {
                    "personne": personne.pk,
                    "type_carte": self.campagne.type_carte_id,
                    "origine": "CAMPAGNE",
                    "motif": "PREMIERE_DELIVRANCE",
                    "confirmation_personne": True,
                },
            },
            format="json",
        )
        reponse = self.client.post(
            reverse("synchronisation-traiter", args=[reception.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        demande = DemandeCarte.objects.get(pk=reponse.data["resultat_serveur"]["id"])
        self.assertEqual(demande.personne, personne)
        self.assertEqual(demande.statut, DemandeCarte.Statut.EN_ATTENTE_CONTROLE)
        self.assertEqual(demande.source_collecte, DemandeCarte.SourceCollecte.MOBILE)
        self.assertTrue(demande.confirmation_personne)
        self.assertTrue(reponse.data["resultat_serveur"]["id"])

        repetition = self.client.post(
            reverse("synchronisation-traiter", args=[reception.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(repetition.status_code, status.HTTP_200_OK)
        self.assertEqual(
            repetition.data["resultat_serveur"]["id"],
            demande.pk,
        )
        self.assertEqual(DemandeCarte.objects.count(), 1)

    def test_demande_avec_photo_requise_peut_etre_reprise_apres_upload(self):
        self.campagne.type_carte.photographie_obligatoire = True
        self.campagne.type_carte.save(update_fields=("photographie_obligatoire",))
        personne_operation, personne = self._operation_personne_traitée()
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "DEMANDE",
                "donnees": {
                    "personne": personne.pk,
                    "type_carte": self.campagne.type_carte_id,
                    "origine": "CAMPAGNE",
                    "motif": "PREMIERE_DELIVRANCE",
                },
            },
            format="json",
        )
        url_traitement = reverse(
            "synchronisation-traiter",
            args=[reception.data["id"]],
        )

        sans_photo = self.client.post(url_traitement, {}, format="json")
        self.assertEqual(sans_photo.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(sans_photo.data["code"], "PHOTO_REQUISE")
        self.assertTrue(sans_photo.data["reessayable"])
        operation = OperationSynchronisation.objects.get(pk=reception.data["id"])
        self.assertEqual(operation.statut, OperationSynchronisation.Statut.RECUE)

        with TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            photo = self._envoyer_photo(personne_operation, self._image_upload())
            self.assertEqual(photo.status_code, status.HTTP_200_OK)
            avec_photo = self.client.post(url_traitement, {}, format="json")

        self.assertEqual(avec_photo.status_code, status.HTTP_200_OK, avec_photo.data)
        demande = DemandeCarte.objects.get(pk=avec_photo.data["resultat_serveur"]["id"])
        self.assertEqual(demande.personne_id, personne.pk)

    def test_demande_dupliquee_devient_un_conflit_sans_nouvelle_demande(self):
        personne_id, _ = self._operation_personne_traitée(
            nom="Demande",
            prenoms="Dupliquee",
        )
        personne_operation = OperationSynchronisation.objects.get(pk=personne_id)
        personne = personne_operation.resultat_serveur["id"]

        def recevoir_demande():
            reception = self.client.post(
                reverse("synchronisation-list"),
                {
                    "identifiant_operation": str(uuid.uuid4()),
                    "campagne": self.campagne.pk,
                    "type_operation": "DEMANDE",
                    "donnees": {
                        "personne": personne,
                        "type_carte": self.campagne.type_carte_id,
                        "origine": "CAMPAGNE",
                        "motif": "PREMIERE_DELIVRANCE",
                    },
                },
                format="json",
            )
            response = self.client.post(
                reverse("synchronisation-traiter", args=[reception.data["id"]]),
                {},
                format="json",
            )
            return reception, response

        _, premiere = recevoir_demande()
        conflit_reception, conflit = recevoir_demande()
        self.assertEqual(premiere.status_code, status.HTTP_200_OK)
        self.assertEqual(conflit.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(conflit.data["code"], "DEMANDE_EXISTANTE")
        self.assertTrue(conflit.data["demande_existante"]["reference"])
        rejeu = self.client.post(
            reverse("synchronisation-traiter", args=[conflit_reception.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(rejeu.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(rejeu.data, conflit.data)
        self.assertEqual(DemandeCarte.objects.count(), 1)

    def test_recevoir_operations_en_lot(self):
        identifiant = uuid.uuid4()
        campagne_non_affectee = Campagne.objects.create(
            nom="Campagne hors affectation",
            type_carte=self.campagne.type_carte,
            date_debut="2026-01-01",
            date_fin="2026-12-31",
            statut=Campagne.Statut.ACTIVE,
        )
        reponse = self.client.post(
            reverse("synchronisation-batch"),
            {
                "operations": [
                    {
                        "identifiant_operation": str(identifiant),
                        "campagne": self.campagne.pk,
                        "type_operation": "PERSONNE",
                        "donnees": {"nom": "Moussa", "prenoms": "Ali"},
                    },
                    {
                        "identifiant_operation": str(uuid.uuid4()),
                        "campagne": self.campagne.pk,
                        "type_operation": "PERSONNE",
                        "donnees": {"nom": "Fatime", "prenoms": "Amina"},
                    },
                    {
                        "identifiant_operation": str(uuid.uuid4()),
                        "campagne": campagne_non_affectee.pk,
                        "type_operation": "PERSONNE",
                        "donnees": {"nom": "Non autorisé"},
                    },
                ],
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(len(reponse.data["operations"]), 3)
        self.assertTrue(all(item["accepte"] for item in reponse.data["operations"][:2]))
        self.assertEqual(
            reponse.data["operations"][2]["code"],
            "CAMPAGNE_NON_AUTORISEE",
        )

    def test_traiter_personne_par_identite_exacte_sans_doublon(self):
        premiere_operation = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {
                    "nom": "Diallo",
                    "prenoms": "Mariam",
                    "date_naissance": "2004-02-10",
                },
            },
            format="json",
        )
        premiere_reponse = self.client.post(
            reverse(
                "synchronisation-traiter",
                args=[premiere_operation.data["id"]],
            ),
            {},
            format="json",
        )
        premiere = Personne.objects.get(
            pk=premiere_reponse.data["resultat_serveur"]["id"]
        )
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {
                    "nom": "Diallo",
                    "prenoms": "Mariam",
                    "date_naissance": "2004-02-10",
                },
            },
            format="json",
        )
        reponse = self.client.post(
            reverse("synchronisation-traiter", args=[reception.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_200_OK)
        self.assertEqual(Personne.objects.count(), 1)
        self.assertEqual(reponse.data["resultat_serveur"]["id"], premiere.pk)

    def test_personne_legacy_cree_un_conflit_rejouable_sans_doublon(self):
        Personne.objects.create(
            nom="Legacy",
            prenoms="Sans campagne",
            date_naissance="2001-04-02",
        )
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {
                    "nom": "Legacy",
                    "prenoms": "Sans campagne",
                    "date_naissance": "2001-04-02",
                },
            },
            format="json",
        )
        url_traitement = reverse(
            "synchronisation-traiter",
            args=[reception.data["id"]],
        )

        premier = self.client.post(url_traitement, {}, format="json")
        rejeu = self.client.post(url_traitement, {}, format="json")
        self.assertEqual(premier.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(premier.data["code"], "PERSONNE_DOUBLON")
        self.assertEqual(rejeu.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(rejeu.data, premier.data)
        self.assertEqual(Personne.objects.count(), 1)

    def _image_upload(self, *, couleur=(20, 40, 60), nom="photo.jpg"):
        contenu = BytesIO()
        Image.new("RGB", (3, 3), couleur).save(contenu, format="JPEG")
        return SimpleUploadedFile(
            nom,
            contenu.getvalue(),
            content_type="image/jpeg",
        )

    def _operation_personne_traitée(self, *, nom="Photo", prenoms="Test"):
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {
                    "nom": nom,
                    "prenoms": prenoms,
                    "date_naissance": "2000-01-01",
                },
            },
            format="json",
        )
        self.assertEqual(reception.status_code, status.HTTP_201_CREATED)
        traitement = self.client.post(
            reverse("synchronisation-traiter", args=[reception.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(traitement.status_code, status.HTTP_200_OK)
        return reception.data["id"], Personne.objects.get(
            pk=traitement.data["resultat_serveur"]["id"]
        )

    def _envoyer_photo(self, operation_id, image):
        return self.client.post(
            reverse("synchronisation-photographie", args=[operation_id]),
            {"photographie": image},
            format="multipart",
        )

    def test_upload_photo_principale_et_rejeu_idempotent_via_stockage_configure(self):
        operation_id, personne = self._operation_personne_traitée()
        with TemporaryDirectory() as dossier:
            stockage = FileSystemStorage(location=dossier)
            with patch("apps.collecte.views.default_storage", stockage):
                premiere = self._envoyer_photo(
                    operation_id,
                    self._image_upload(),
                )
                self.assertEqual(premiere.status_code, status.HTTP_200_OK)
                self.assertTrue(premiere.data["photographie_synchronisee"])
                self.assertFalse(premiere.data["idempotent"])

                personne.refresh_from_db()
                self.assertTrue(personne.photographie.name.startswith(
                    f"photos/personnes/{personne.pk}/"
                ))
                self.assertTrue(stockage.exists(personne.photographie.name))

                seconde = self._envoyer_photo(
                    operation_id,
                    self._image_upload(),
                )
                self.assertEqual(seconde.status_code, status.HTTP_200_OK)
                self.assertTrue(seconde.data["idempotent"])
                self.assertEqual(
                    seconde.data["empreinte_sha256"],
                    premiere.data["empreinte_sha256"],
                )
                fichiers = list(stockage.listdir(f"photos/personnes/{personne.pk}")[1])
                self.assertEqual(len(fichiers), 1)

    def test_upload_photo_identique_avec_autre_uuid_reutilise_le_fichier(self):
        premier_id, personne = self._operation_personne_traitée()
        second_id, _ = self._operation_personne_traitée()
        with TemporaryDirectory() as dossier:
            stockage = FileSystemStorage(location=dossier)
            with patch("apps.collecte.views.default_storage", stockage):
                premiere = self._envoyer_photo(
                    premier_id,
                    self._image_upload(),
                )
                seconde = self._envoyer_photo(
                    second_id,
                    self._image_upload(),
                )
            self.assertEqual(premiere.status_code, status.HTTP_200_OK)
            self.assertEqual(seconde.status_code, status.HTTP_200_OK)
            self.assertTrue(seconde.data["fichier_reutilise"])
            personne.refresh_from_db()
            self.assertTrue(personne.photographie.name.endswith(
                f"{premiere.data['empreinte_sha256']}.jpg"
            ))
            self.assertEqual(
                len(stockage.listdir(f"photos/personnes/{personne.pk}")[1]),
                1,
            )

    def test_upload_photo_different_sur_meme_operation_retourne_conflit(self):
        operation_id, personne = self._operation_personne_traitée()
        with TemporaryDirectory() as dossier:
            stockage = FileSystemStorage(location=dossier)
            with patch("apps.collecte.views.default_storage", stockage):
                premiere = self._envoyer_photo(operation_id, self._image_upload())
                conflit = self._envoyer_photo(
                    operation_id,
                    self._image_upload(couleur=(200, 10, 30)),
                )
            self.assertEqual(premiere.status_code, status.HTTP_200_OK)
            self.assertEqual(conflit.status_code, status.HTTP_409_CONFLICT)
            self.assertEqual(conflit.data["code"], "PHOTO_UUID_REUTILISEE")
            self.assertEqual(
                len(stockage.listdir(f"photos/personnes/{personne.pk}")[1]),
                1,
            )

    def test_upload_photo_refuse_une_extension_non_autorisee(self):
        operation_id, _ = self._operation_personne_traitée()
        response = self._envoyer_photo(
            operation_id,
            self._image_upload(nom="photo.gif"),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_upload_photo_refuse_un_fichier_de_plus_de_5_mo(self):
        operation_id, _ = self._operation_personne_traitée()
        contenu = BytesIO()
        Image.new("RGB", (3, 3), (10, 20, 30)).save(contenu, format="JPEG")
        bytes_image = contenu.getvalue()
        contenu_surdimensionne = bytes_image + b"x" * (
            5 * 1024 * 1024 + 1 - len(bytes_image)
        )
        response = self._envoyer_photo(
            operation_id,
            SimpleUploadedFile(
                "photo.jpg",
                contenu_surdimensionne,
                content_type="image/jpeg",
            ),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_un_agent_ne_peut_pas_lire_ou_traiter_operation_d_un_autre(self):
        reception = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Privé"},
            },
            format="json",
        )
        autre_agent = get_user_model().objects.create_user(
            email="collecte-autre@example.com",
            password="MotDePasseTresSolide!2026",
        )
        AffectationCampagne.objects.create(
            campagne=self.campagne,
            agent=autre_agent,
        )
        self.client.force_authenticate(autre_agent)

        self.assertEqual(
            self.client.get(
                reverse("synchronisation-detail", args=[reception.data["id"]])
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.post(
                reverse("synchronisation-traiter", args=[reception.data["id"]]),
                {},
                format="json",
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.post(
                reverse("synchronisation-photographie", args=[reception.data["id"]]),
                {"photographie": self._image_upload()},
                format="multipart",
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_seul_un_agent_actif_peut_utiliser_la_synchronisation(self):
        administrateur = get_user_model().objects.create_user(
            email="admin.collecte@example.com",
            password="MotDePasseTresSolide!2026",
            role=get_user_model().Role.ADMIN,
        )
        self.client.force_authenticate(administrateur)
        reponse = self.client.post(
            reverse("synchronisation-list"),
            {
                "identifiant_operation": str(uuid.uuid4()),
                "campagne": self.campagne.pk,
                "type_operation": "PERSONNE",
                "donnees": {"nom": "Interdit"},
            },
            format="json",
        )
        self.assertEqual(reponse.status_code, status.HTTP_403_FORBIDDEN)
