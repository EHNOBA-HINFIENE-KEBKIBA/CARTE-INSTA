# API backend pour la collecte mobile

Le backend Django reste la source de vérité. Ces routes s'adressent à un utilisateur
authentifié de rôle `AGENT`, actif et affecté à la campagne concernée. Les campagnes,
personnes, demandes, structures, fichiers et opérations sont filtrés selon ce périmètre;
un agent ne peut ni consulter ni traiter l'opération d'un autre agent.

## Campagne et formulaire

- `GET /api/campagnes/{id}/` retourne le snapshot figé de la campagne dans
  `formulaire_snapshot`, sa `formulaire_version`, son `type_carte`, ses
  `structures_autorisees` et les identifiants de `elements_structure_autorises`.
- `GET /api/structures/` reste la liste générale utilisée par le web.
  Pour une collecte mobile, utiliser `structures_autorisees` du détail de la campagne
  sélectionnée; cette liste inclut uniquement les structures actives permises par sa
  configuration et leurs descendants.
- `GET /api/personnes/?campagne={id}` liste les personnes accessibles dans cette
  campagne. Les lectures et modifications individuelles exigent le même paramètre.

Une campagne non affectée n'est pas visible par l'agent. La liste des personnes exige
une campagne affectée. Une personne est accessible si elle est explicitement associée
à cette campagne, ou si une demande ou une opération PERSONNE traitée prouve son lien
avec elle. Les personnes historiques sans lien prouvé restent visibles aux
administrateurs, mais ne sont pas attribuées automatiquement aux agents. Un
administrateur peut autoriser leur réutilisation dans le détail de la personne; cette
association est historisée. Les agents ne voient que leur propre affectation dans la
réponse de campagne.

`POST /api/personnes/` reste disponible au parcours web existant. Le parcours mobile
doit créer une personne via `/api/synchronisations/` et fournir un UUID explicite;
une identité existante non accessible produit un conflit, sans création d'un doublon.

## Synchronisation hors ligne

- `POST /api/synchronisations/` reçoit une opération `PERSONNE` ou `DEMANDE`.
- `POST /api/synchronisations/batch/` reçoit `{ "operations": [...] }`; chaque élément
  est accepté ou renvoyé avec son erreur.
- `POST /api/synchronisations/{id}/traiter/` traite une opération reçue.

Chaque opération inclut un `identifiant_operation` UUID, `campagne`, `type_operation`
et `donnees`. Réutiliser le même UUID et le même contenu renvoie l'opération existante;
réutiliser un UUID avec un autre contenu est refusé. Une opération PERSONNE traitée
retourne l'identifiant serveur à utiliser dans l'opération DEMANDE suivante.

Ordre recommandé: traiter PERSONNE, synchroniser sa photo si elle est obligatoire, puis
traiter DEMANDE. Une demande traitée est rejouable après une interruption réseau. Si la
photo obligatoire manque, le serveur retourne `409` avec `code: "PHOTO_REQUISE"` et
`reessayable: true`; l'opération reste `RECUE`, de sorte que le même UUID peut être
retenté après l'envoi de la photo.

Les conflits terminaux sont mémorisés et un rejeu renvoie le même objet HTTP 409. Le
contrat fournit `code`, `message`, `id_operation`, `identifiant_operation`, `campagne`
et `action_requise`. Codes possibles:

- `DEMANDE_EXISTANTE`, éventuellement accompagné de `demande_existante` lorsque
  l'agent a le droit de consulter cette demande.
- `PERSONNE_DOUBLON`, `CAMPAGNE_NON_AUTORISEE`,
  `STRUCTURE_NON_AUTORISEE`, `FORMULAIRE_INCOMPATIBLE`, `CONFLIT_DONNEES`.
- Lors d'un conflit d'UUID photo, `PHOTO_UUID_REUTILISEE` fournit les empreintes reçue
  et attendue. L'application doit conserver ses données locales; pour corriger une
  opération terminale avec un contenu différent, créer une nouvelle opération UUID.

Une demande peut inclure `confirmation_personne` (`true`, `false` ou `null`). Cette
valeur est retournée dans le détail de la demande.

## Photographie principale

Après le traitement de l'opération PERSONNE, envoyer un fichier multipart dans le champ
`photographie` à `POST /api/synchronisations/{id}/photographie/`. Seuls les contenus
JPEG et PNG valides, de 5 Mo maximum, sont acceptés. Le serveur vérifie l'agent,
l'affectation et l'identifiant de personne issu de l'opération, puis renseigne
`Personne.photographie` via le stockage Django configuré (Cloudflare R2 en production).

Le résultat contient notamment `personne`, `photographie_synchronisee`,
`empreinte_sha256`, `idempotent` et `fichier_reutilise`; il ne fournit pas d'URL signée
comme référence permanente. Le rejeu du même fichier avec le même UUID est idempotent.
Un contenu différent avec ce même UUID renvoie `409`; un fichier déjà présent pour
cette personne et cette empreinte est réutilisé.

Les tests utilisent un stockage local de substitution. Pour valider R2 réellement,
exécuter dans un environnement de test isolé avec un bucket dédié: (1) vérifier que
l'upload crée l'objet avec la clé attendue, (2) vérifier `exists` puis la réutilisation
sur rejeu, (3) vérifier qu'un second UUID avec la même empreinte ne crée pas un second
objet, (4) vérifier le remplacement de `Personne.photographie` et la lecture via
l'application, (5) vérifier les erreurs réseau/permissions R2 et l'absence de perte de
l'opération, puis (6) supprimer les objets de test. Aucun test R2 réel n'est exécuté
par la suite locale.

Les agents peuvent consulter les fichiers liés à leur périmètre, mais ne peuvent pas
créer ou déplacer des `FichierLie` via l'API générique.

## Migrations

Appliquer les migrations Django avec `python manage.py migrate` :

- `collecte.0002_operationsynchronisation_empreinte_photographie` ajoute l'empreinte
  de photographie à une opération de synchronisation.
- `demandes.0006_demandecarte_confirmation_personne` ajoute la confirmation nullable;
  les demandes existantes conservent `null`.
- `personnes.0004_personnecampagne` ajoute les associations traçables entre personne
  et campagne. La migration ne rattache aucune personne historique automatiquement.
