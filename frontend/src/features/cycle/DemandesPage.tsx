
import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert,
  Badge,
  Button,
  Form,
  Modal,
  Spinner,
  Table,
} from 'react-bootstrap'
import { apiRequest } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { PaginationControls } from '../../shared/components/PaginationControls'
import { useAuth } from '../auth/useAuth'
import { optionsChampStructure, structuresDisponiblesPourCampagne } from './structureFieldOptions'
import { apiErrorMessage, fetchAll, requireData } from './api'
import {
  createUnifiedRecensementFields,
  distributeUnifiedValues,
  initialUnifiedFieldValues,
  personFieldOptionLabels,
  unifiedKeyForCardField,
  type UnifiedRecensementField,
} from './unifiedRecensementFields'
import {
  requestStatusLabels,
  type Campaign,
  type CampaignCardType,
  type CardRequest,
  type CardRequestStatus,
  type PageResult,
  type PersonOption,
} from './types'
import type { StructureType } from '../referentiels/types'

const pageSize = 25

const requestStatuses = Object.keys(
  requestStatusLabels,
) as CardRequestStatus[]

const requestMotives = [
  ['PREMIERE_DELIVRANCE', 'Première délivrance'],
  ['RENOUVELLEMENT', 'Renouvellement'],
  ['REMPLACEMENT', 'Remplacement'],
  ['PERTE', 'Perte'],
  ['VOL', 'Vol'],
  ['DETERIORATION', 'Détérioration'],
  ['CORRECTION', 'Correction administrative'],
  ['AUTRE', 'Autre motif'],
] as const

const requestOrigins = [
  ['CAMPAGNE', 'Campagne'],
  ['AGENT', 'Agent de collecte'],
  ['ADMINISTRATEUR', 'Administrateur'],
  ['RENOUVELLEMENT', 'Renouvellement'],
  ['PERTE', 'Perte'],
  ['DETERIORATION', 'Détérioration'],
] as const

type StructureOption = {
  id: number
  nom: string
  code: string
  type_structure: StructureType
  structure_parente: number | null
  type_carte: number | null
  active?: boolean
}

type RequestFormProps = {
  request?: CardRequest
  people: PersonOption[]
  structures: StructureOption[]
  cardTypes: CampaignCardType[]
  campaigns: Campaign[]
  onHide: () => void
  onSaved: (
    request: CardRequest,
    documents: File[],
    dynamicFiles: { champ_code: string; fichier: File }[],
  ) => Promise<void>
  onPersonCreated: (person: PersonOption) => void
}

type PersonForm = {
  nom: string
  prenoms: string
  sexe: string
  date_naissance: string
  lieu_naissance: string
  ville_residence: string
  nationalite: string
  telephone: string
  email: string
  matricule: string
  type_identifiant: 'MATRICULE_ETUDIANT' | 'MATRICULE_PROFESSIONNEL' | 'IDENTIFIANT_EXTERNE'
}

const emptyPerson: PersonForm = {
  nom: '',
  prenoms: '',
  sexe: '',
  date_naissance: '',
  lieu_naissance: '',
  ville_residence: '',
  nationalite: 'Tchadienne',
  telephone: '',
  email: '',
  matricule: '',
  type_identifiant: 'MATRICULE_ETUDIANT',
}

function RequestModal({
  request: editingRequest,
  people,
  structures,
  cardTypes,
  campaigns,
  onHide,
  onSaved,
  onPersonCreated,
}: RequestFormProps) {
  const [form, setForm] = useState({
    personne: editingRequest ? String(editingRequest.personne) : '',
    campagne: editingRequest?.campagne
      ? String(editingRequest.campagne)
      : '',
    origine: editingRequest?.origine ?? 'CAMPAGNE',
    motif: editingRequest?.motif ?? 'PREMIERE_DELIVRANCE',
  })
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() => {
    const type = cardTypes.find(
      (item) =>
        item.id === campaigns.find(
          (campaign) => campaign.id === editingRequest?.campagne,
        )?.type_carte,
    )
    const unifiedFields = createUnifiedRecensementFields(type?.champs ?? [], {
      photographyRequired: type?.photographie_obligatoire,
      documentsRequired: type?.documents_obligatoires,
    })
    const values = initialUnifiedFieldValues(unifiedFields)
    for (const field of type?.champs ?? []) {
      const key = unifiedKeyForCardField(field)
      const existing = editingRequest?.informations_specifiques[field.code]
      if (existing !== undefined) values[key] = Array.isArray(existing)
        ? existing.join(',')
        : String(existing ?? '')
    }
    const person = people.find((item) => item.id === editingRequest?.personne)
    if (person) {
      const personValues: Record<string, string> = {
        nom: person.nom,
        prenoms: person.prenoms,
        sexe: person.sexe ?? '',
        date_naissance: person.date_naissance ?? '',
        lieu_naissance: person.lieu_naissance ?? '',
        ville_residence: person.ville_residence ?? '',
        nationalite: person.nationalite ?? '',
        telephone: person.telephone ?? '',
        email: person.email ?? '',
        matricule: person.identifiants?.[0]?.valeur ?? '',
      }
      Object.entries(personValues).forEach(([key, value]) => {
        if (values[`person:${key}`] === '') values[`person:${key}`] = value
      })
    }
    return values
  })

  const [personForm, setPersonForm] = useState<PersonForm>(emptyPerson)
  const [personPhoto, setPersonPhoto] = useState<File | null>(null)
  const [matchingPeople, setMatchingPeople] = useState<PersonOption[]>([])
  const [identityChecked, setIdentityChecked] = useState(false)
  const [createAfterMatchReview, setCreateAfterMatchReview] = useState(false)
  const [documents, setDocuments] = useState<File[]>([])
  const [dynamicFiles, setDynamicFiles] = useState<Record<string, File>>({})
  const [saving, setSaving] = useState(false)
  const [creatingPerson, setCreatingPerson] = useState(false)
  const [showPersonForm, setShowPersonForm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [identityWarning, setIdentityWarning] = useState<string | null>(null)

  const selectedCampaign = campaigns.find(
    (campaign) => campaign.id === Number(form.campagne),
  )

  const selectedType = cardTypes.find(
    (type) => type.id === selectedCampaign?.type_carte,
  )

  const authorizedStructures = useMemo(() => {
    if (!selectedCampaign) return []
    return structuresDisponiblesPourCampagne(
      structures,
      selectedCampaign.type_carte,
      selectedCampaign.elements_structure_autorises ?? [],
    )
  }, [selectedCampaign, structures])

  const activeFields = useMemo(
    () => createUnifiedRecensementFields(selectedType?.champs ?? [], {
      photographyRequired: selectedType?.photographie_obligatoire,
      documentsRequired: selectedType?.documents_obligatoires,
    }),
    [selectedType],
  )

  function updateFieldValue(field: UnifiedRecensementField, value: string) {
    setFieldValues((current) => {
      const next = { ...current, [field.key]: value }
      const structures = activeFields.filter(
        (item) => item.cardField?.type_champ === 'STRUCTURE',
      )
      const position = structures.findIndex((item) => item.key === field.key)
      if (position >= 0) {
        structures.slice(position + 1).forEach((item) => {
          next[item.key] = ''
        })
      }
      return next
    })
  }

  function changeCampaign(value: string) {
    const campaign = campaigns.find(
      (item) => item.id === Number(value),
    )

    const type = cardTypes.find(
      (item) => item.id === campaign?.type_carte,
    )

    const newFields = createUnifiedRecensementFields(type?.champs ?? [], {
      photographyRequired: type?.photographie_obligatoire,
      documentsRequired: type?.documents_obligatoires,
    })

    setForm((current) => ({
      ...current,
      campagne: value,
      personne: '',
    }))
    setFieldValues(initialUnifiedFieldValues(newFields))
    setDynamicFiles({})
    setDocuments([])
  }

  function structuresForField(field: UnifiedRecensementField) {
    if (!field.cardField) return []
    const specificValues = Object.fromEntries(
      activeFields.flatMap((item) =>
        item.cardField
          ? [[item.cardField.code, fieldValues[item.key] ?? '']]
          : [],
      ),
    )
    return optionsChampStructure(
      field.cardField,
      selectedType?.champs ?? [],
      authorizedStructures,
      specificValues,
    )
  }

  function parentFieldFor(field: UnifiedRecensementField) {
    const index = activeFields.findIndex((item) => item.key === field.key)
    return activeFields
      .slice(0, index)
      .reverse()
      .find((item) => item.cardField?.type_champ === 'STRUCTURE')
  }

  function updatePersonForm<Key extends keyof PersonForm>(
    key: Key,
    value: PersonForm[Key],
  ) {
    setPersonForm((current) => ({ ...current, [key]: value }))
    setIdentityChecked(false)
    setMatchingPeople([])
    setCreateAfterMatchReview(false)
  }

  async function verifyPersonIdentity() {
    const queries = [
      personForm.matricule.trim(),
      personForm.nom.trim(),
      personForm.prenoms.trim(),
      personForm.telephone.trim(),
    ].filter(Boolean)
    if (queries.length === 0) {
      setError('Saisissez au moins un nom, un matricule ou un téléphone.')
      return
    }

    setCreatingPerson(true)
    setError(null)
    try {
      const responses = await Promise.all(queries.map((query) =>
        apiRequest<PageResult<PersonOption>>(
          `/personnes/?recherche=${encodeURIComponent(query)}`,
        ),
      ))
      const uniquePeople = new Map<number, PersonOption>()
      responses.forEach((response) =>
        response?.results.forEach((person) => uniquePeople.set(person.id, person)),
      )
      setMatchingPeople([...uniquePeople.values()])
      setIdentityChecked(true)
    } catch (identityError) {
      setError(apiErrorMessage(identityError))
    } finally {
      setCreatingPerson(false)
    }
  }

  async function createPerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!identityChecked) {
      setError('Vérifiez d’abord si la personne est déjà enregistrée.')
      return
    }
    if (matchingPeople.length > 0 && !createAfterMatchReview) {
      setError('Examinez les correspondances ou confirmez explicitement la création d’une nouvelle identité.')
      return
    }
    if (
      personPhoto &&
      (personPhoto.size > 5 * 1024 * 1024 ||
        !['image/jpeg', 'image/png'].includes(personPhoto.type))
    ) {
      setError('La photographie doit être un JPEG ou PNG de 5 Mo maximum.')
      return
    }
    setCreatingPerson(true)
    setError(null)

    try {
      const created = requireData(
        await apiRequest<PersonOption>('/personnes/', {
          method: 'POST',
          body: JSON.stringify({
            nom: personForm.nom.trim(),
            prenoms: personForm.prenoms.trim(),
            sexe: personForm.sexe || '',
            date_naissance: personForm.date_naissance || null,
            lieu_naissance: personForm.lieu_naissance,
            ville_residence: personForm.ville_residence,
            nationalite: personForm.nationalite,
            telephone: personForm.telephone,
            email: personForm.email,
            identifiants: personForm.matricule.trim()
              ? [{
                  type_identifiant: personForm.type_identifiant,
                  valeur: personForm.matricule.trim(),
                }]
              : [],
          }),
        }),
      )

      onPersonCreated(created)

      setForm((current) => ({
        ...current,
        personne: String(created.id),
      }))

      setIdentityWarning(
        created.doublons_potentiels?.length
          ? `Identité enregistrée avec correspondance(s) à vérifier : ${created.doublons_potentiels.join(', ')}.`
          : null,
      )
      if (personPhoto) {
        const photoData = new FormData()
        photoData.set('photographie', personPhoto)
        const updated = requireData(await apiRequest<PersonOption>(
          `/personnes/${created.id}/`,
          { method: 'PATCH', body: photoData },
        ))
        onPersonCreated(updated)
      }

      setPersonForm(emptyPerson)
      setPersonPhoto(null)
      setMatchingPeople([])
      setIdentityChecked(false)
      setCreateAfterMatchReview(false)
      setShowPersonForm(false)
    } catch (createError) {
      setError(apiErrorMessage(createError))
    } finally {
      setCreatingPerson(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!form.campagne || !selectedCampaign || !selectedType) {
      setError('Sélectionnez une campagne valide.')
      return
    }

    const invalidFile = documents.find(
      (file) =>
        file.size > 10 * 1024 * 1024 ||
        !/\.(pdf|jpe?g|png)$/i.test(file.name),
    )

    if (invalidFile) {
      setError(
        `${invalidFile.name} dépasse 10 Mo ou n'est pas un PDF, JPEG ou PNG.`,
      )
      return
    }

    if (
      personPhoto &&
      (personPhoto.size > 5 * 1024 * 1024 ||
        !['image/jpeg', 'image/png'].includes(personPhoto.type))
    ) {
      setError('La photographie doit être un JPEG ou PNG de 5 Mo maximum.')
      return
    }

    const invalidDynamicFile = Object.entries(dynamicFiles).find(
      ([code, file]) => {
        const field = activeFields.find((item) => item.cardField?.code === code)
        const photo = field?.type_champ === 'PHOTO'
        return (
          file.size > (photo ? 5 : 10) * 1024 * 1024 ||
          (photo
            ? !['image/jpeg', 'image/png'].includes(file.type)
            : !/\.(pdf|jpe?g|png)$/i.test(file.name))
        )
      },
    )
    if (invalidDynamicFile) {
      setError(
        `Le fichier du champ « ${activeFields.find((field) => field.cardField?.code === invalidDynamicFile[0])?.libelle ?? invalidDynamicFile[0]} » n'a pas un format ou une taille autorisés.`,
      )
      return
    }

    if (
      selectedType.documents_obligatoires &&
      documents.length === 0 &&
      !editingRequest
    ) {
      setError(
        'Ajoutez au moins un document justificatif pour ce type de carte.',
      )
      return
    }

    for (const field of activeFields) {
      const value = fieldValues[field.key]
      const filePresent = field.type_champ === 'PHOTO'
        ? field.cardField
          ? Boolean(
              dynamicFiles[field.cardField.code] ||
              editingRequest?.documents.some(
                (document) => document.champ_code === field.cardField?.code,
              ),
            )
          : Boolean(
              personPhoto ||
              (form.personne && people.find((item) => item.id === Number(form.personne))?.photographie),
            )
        : field.multipleFiles
          ? documents.length > 0 || Boolean(editingRequest?.documents.length)
          : Boolean(
              (field.cardField && dynamicFiles[field.cardField.code]) ||
              editingRequest?.documents.some(
                (document) => document.champ_code === field.cardField?.code,
              ),
            )

      if (
        field.obligatoire &&
        (field.type_champ === 'PHOTO' || field.type_champ === 'FICHIER'
          ? !filePresent
          : value === undefined || value === '')
      ) {
        setError(`Le champ « ${field.libelle} » est obligatoire.`)
        return
      }
    }

    const destinations = distributeUnifiedValues(activeFields, fieldValues)
    const identity = {
      nom: destinations.person.nom?.trim() ?? '',
      prenoms: destinations.person.prenoms?.trim() ?? '',
      sexe: destinations.person.sexe ?? '',
      date_naissance: destinations.person.date_naissance || null,
      lieu_naissance: destinations.person.lieu_naissance ?? '',
      ville_residence: destinations.person.ville_residence ?? '',
      nationalite: destinations.person.nationalite ?? '',
      telephone: destinations.person.telephone ?? '',
      email: destinations.person.email ?? '',
      matricule: destinations.person.matricule?.trim() ?? '',
    }
    if (!identity.nom || !identity.prenoms) {
      setError('Le nom et les prénoms sont obligatoires.')
      return
    }
    if (!form.personne) {
      const query = identity.matricule || `${identity.nom} ${identity.prenoms}`
      try {
        const matches = await apiRequest<PageResult<PersonOption>>(
          `/personnes/?recherche=${encodeURIComponent(query)}`,
        )
        const possibleMatches = matches?.results.filter((person) =>
          identity.matricule
            ? person.identifiants?.some(
                (item) => item.valeur.toLowerCase() === identity.matricule.toLowerCase(),
              )
            : person.nom.toLowerCase() === identity.nom.toLowerCase() &&
              person.prenoms.toLowerCase() === identity.prenoms.toLowerCase(),
        ) ?? []
        if (possibleMatches.length) {
          setMatchingPeople(possibleMatches)
          setError('Une identité similaire existe déjà. Sélectionnez-la ci-dessous avant de poursuivre.')
          return
        }
      } catch (identityError) {
        setError(apiErrorMessage(identityError))
        return
      }
    }

    setSaving(true)

    try {
      const { matricule, ...personData } = identity
      let personId = form.personne ? Number(form.personne) : 0
      if (!personId) {
        const person = requireData(await apiRequest<PersonOption>('/personnes/', {
          method: 'POST',
          body: JSON.stringify({
            ...personData,
            identifiants: matricule
              ? [{
                  type_identifiant: selectedType.categorie === 'PERSONNEL'
                    ? 'MATRICULE_PROFESSIONNEL'
                    : ['ETUDIANTE', 'RESPONSABLE_ETUDIANT'].includes(selectedType.categorie)
                      ? 'MATRICULE_ETUDIANT'
                      : 'IDENTIFIANT_EXTERNE',
                  valeur: matricule,
                }]
              : [],
          }),
        }))
        personId = person.id
        onPersonCreated(person)
        if (personPhoto) {
          const data = new FormData()
          data.set('photographie', personPhoto)
          const updated = requireData(await apiRequest<PersonOption>(
            `/personnes/${personId}/`,
            { method: 'PATCH', body: data },
          ))
          onPersonCreated(updated)
        }
      } else if (!editingRequest) {
        const updated = requireData(await apiRequest<PersonOption>(
          `/personnes/${personId}/`,
          {
            method: 'PATCH',
            body: JSON.stringify(personData),
          },
        ))
        onPersonCreated(updated)
        if (personPhoto) {
          const data = new FormData()
          data.set('photographie', personPhoto)
          const updatedWithPhoto = requireData(await apiRequest<PersonOption>(
            `/personnes/${personId}/`,
            { method: 'PATCH', body: data },
          ))
          onPersonCreated(updatedWithPhoto)
        }
      }

      const savedRequest = requireData(
        await apiRequest<CardRequest>(
          editingRequest
            ? `/demandes-cartes/${editingRequest.id}/`
            : '/demandes-cartes/',
          {
            method: editingRequest ? 'PATCH' : 'POST',
            body: JSON.stringify({
              personne: personId,
              type_carte: selectedCampaign.type_carte,
              campagne: selectedCampaign.id,
              origine: form.origine,
              motif: form.motif,
              statut: editingRequest
                ? 'EN_ATTENTE_CONTROLE'
                : 'SOUMISE',
              informations_specifiques: destinations.specific,
            }),
          },
        ),
      )

      await onSaved(
        savedRequest,
        documents,
        Object.entries(dynamicFiles).map(([champ_code, fichier]) => ({
          champ_code,
          fichier,
        })),
      )
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  function renderField(field: UnifiedRecensementField) {
    const cardField = field.cardField
    const value = fieldValues[field.key] ?? ''

    const commonProps = {
      required: field.obligatoire,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        updateFieldValue(field, event.target.value),
      value,
    }

    if (field.type_champ === 'STRUCTURE' && cardField) {
      const parentField = parentFieldFor(field)
      const parentSelected = Boolean(
        parentField && fieldValues[parentField.key],
      )
      return (
        <Form.Select
          disabled={Boolean(parentField && !parentSelected)}
          {...commonProps}
        >
          <option value="">
            {parentField && !parentSelected
              ? `Sélectionnez d’abord ${parentField.libelle.toLowerCase()}`
              : 'Sélectionner une structure'}
          </option>
          {structuresForField(field).map((structure) => (
            <option key={structure.id} value={structure.id}>
              {structure.nom} · {structure.code}
            </option>
          ))}
        </Form.Select>
      )
    }

    if (
      field.type_champ === 'LISTE' ||
      field.type_champ === 'CHOIX_UNIQUE'
    ) {
      return (
        <Form.Select {...commonProps}>
          <option value="">Sélectionner</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {personFieldOptionLabels[option] ?? option}
            </option>
          ))}
        </Form.Select>
      )
    }

    if (field.type_champ === 'CHOIX_MULTIPLE') {
      const selected = value ? value.split('|') : []

      return (
        <div className="border rounded p-3">
          {field.options.map((option) => (
            <Form.Check
              key={option}
              type="checkbox"
              label={option}
              checked={selected.includes(option)}
              required={field.obligatoire && selected.length === 0}
              onChange={(event) => {
                const next = event.target.checked
                  ? [...selected, option]
                  : selected.filter((item) => item !== option)

                updateFieldValue(field, next.join('|'))
              }}
            />
          ))}
        </div>
      )
    }

    if (field.type_champ === 'BOOLEEN') {
      return (
        <Form.Select {...commonProps}>
          <option value="">Sélectionner</option>
          <option value="true">Oui</option>
          <option value="false">Non</option>
        </Form.Select>
      )
    }

    if (field.type_champ === 'TEXTE_LONG') {
      return (
        <Form.Control
          as="textarea"
          rows={3}
          minLength={cardField?.longueur_minimale ?? undefined}
          maxLength={cardField?.longueur_maximale ?? undefined}
          {...commonProps}
        />
      )
    }

    if (field.type_champ === 'PHOTO' || field.type_champ === 'FICHIER') {
      if (field.multipleFiles) {
        return (
          <Form.Control
            accept=".pdf,.jpg,.jpeg,.png"
            multiple
            onChange={(event) => setDocuments(Array.from((event.currentTarget as HTMLInputElement).files ?? []))}
            required={field.obligatoire && documents.length === 0 && !editingRequest?.documents.length}
            type="file"
          />
        )
      }
      return (
        <Form.Control
          type="file"
          accept={field.type_champ === 'PHOTO' ? 'image/jpeg,image/png' : '.pdf,.jpg,.jpeg,.png'}
          required={field.obligatoire && !value && (
            field.personField === 'photographie'
              ? !personPhoto && !people.find((person) => person.id === Number(form.personne))?.photographie
              : !editingRequest?.documents.some((document) => document.champ_code === cardField?.code)
          )}
          onChange={(event) => {
            const input = event.currentTarget as HTMLInputElement
            const file = input.files?.[0]
            if (field.personField === 'photographie') {
              setPersonPhoto(file ?? null)
            }
            if (cardField) {
              updateFieldValue(field, file?.name ?? '')
              setDynamicFiles((current) => {
                const next = { ...current }
                if (file) next[cardField.code] = file
                else delete next[cardField.code]
                return next
              })
            }
          }}
        />
      )
    }

    const inputType =
      field.type_champ === 'DATE'
        ? 'date'
        : ['NOMBRE', 'NOMBRE_DECIMAL'].includes(field.type_champ)
          ? 'number'
          : field.type_champ === 'EMAIL'
            ? 'email'
            : field.type_champ === 'TELEPHONE'
              ? 'tel'
              : 'text'

    return (
      <Form.Control
        type={inputType}
        minLength={cardField?.longueur_minimale ?? undefined}
        maxLength={cardField?.longueur_maximale ?? undefined}
        step={field.type_champ === 'NOMBRE_DECIMAL' ? 'any' : undefined}
        {...commonProps}
      />
    )
  }

  return (
    <>
      <Modal onHide={onHide} scrollable show size="xl">
        <Form onSubmit={submit}>
          <Modal.Header closeButton>
            <Modal.Title>
              {editingRequest
                ? `Compléter ${editingRequest.reference}`
                : 'Nouveau recensement'}
            </Modal.Title>
          </Modal.Header>

          <Modal.Body>
            {error && <Alert variant="danger">{error}</Alert>}
            {identityWarning && <Alert variant="warning">{identityWarning}</Alert>}

            <div className="reference-subsection">
              <h3>Campagne</h3>
              <p>
                Choisissez la campagne concernée.
              </p>

              <Form.Group controlId="request-campaign">
                <Form.Label>Campagne *</Form.Label>
                <Form.Select
                  required
                  disabled={Boolean(editingRequest)}
                  value={form.campagne}
                  onChange={(event) =>
                    changeCampaign(event.target.value)
                  }
                >
                  <option value="">Sélectionner une campagne</option>
                  {campaigns
                    .filter((campaign) => campaign.statut === 'ACTIVE')
                    .map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>
                        {campaign.reference} · {campaign.nom}
                      </option>
                    ))}
                </Form.Select>
              </Form.Group>

              {selectedCampaign && (
                <Alert variant="info" className="mt-3 mb-0">
                  <strong>Type de carte :</strong>{' '}
                  {selectedType?.nom ?? 'Type de carte introuvable'}
                  <br />
                  <strong>Année académique :</strong>{' '}
                  {selectedCampaign.annee_academique || '—'}
                </Alert>
              )}
            </div>

            {selectedCampaign && (
              <>
                <div className="reference-subsection">
                  <h3>Formulaire de recensement</h3>
                  <p className="text-secondary">
                    Renseignez les informations demandées pour cette campagne.
                  </p>

                  <div className="row g-3">
                    {!editingRequest && (
                      <div className="col-12">
                        <Form.Group controlId="request-existing-person">
                          <Form.Label>Identité déjà enregistrée (facultatif)</Form.Label>
                          <Form.Select
                            value={form.personne}
                            onChange={(event) => {
                              const person = people.find(
                                (item) => item.id === Number(event.target.value),
                              )
                              setForm((current) => ({ ...current, personne: event.target.value }))
                              if (person) {
                                setFieldValues((current) => ({
                                  ...current,
                                  'person:nom': person.nom,
                                  'person:prenoms': person.prenoms,
                                  'person:sexe': person.sexe ?? '',
                                  'person:date_naissance': person.date_naissance ?? '',
                                  'person:lieu_naissance': person.lieu_naissance ?? '',
                                  'person:ville_residence': person.ville_residence ?? '',
                                  'person:nationalite': person.nationalite ?? '',
                                  'person:telephone': person.telephone ?? '',
                                  'person:email': person.email ?? '',
                                  'person:matricule': person.identifiants?.[0]?.valeur ?? '',
                                }))
                              }
                            }}
                          >
                            <option value="">Créer une nouvelle identité</option>
                            {people.map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.prenoms} {person.nom} · {person.identifiant_interne}
                              </option>
                            ))}
                          </Form.Select>
                        </Form.Group>
                      </div>
                    )}
                    {matchingPeople.length > 0 && (
                      <div className="col-12">
                        <Alert variant="warning">
                          Une identité similaire existe. Sélectionnez-la pour éviter un doublon.
                          <Form.Select
                            className="mt-2"
                            value={form.personne}
                            onChange={(event) => {
                              const person = matchingPeople.find(
                                (item) => item.id === Number(event.target.value),
                              )
                              setForm((current) => ({ ...current, personne: event.target.value }))
                              if (person) {
                                setFieldValues((current) => ({
                                  ...current,
                                  'person:nom': person.nom,
                                  'person:prenoms': person.prenoms,
                                  'person:telephone': person.telephone ?? '',
                                  'person:email': person.email ?? '',
                                  'person:matricule': person.identifiants?.[0]?.valeur ?? '',
                                }))
                              }
                            }}
                          >
                            <option value="">Choisir une identité</option>
                            {matchingPeople.map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.prenoms} {person.nom} · {person.identifiant_interne}
                              </option>
                            ))}
                          </Form.Select>
                        </Alert>
                      </div>
                    )}
                    <div className="col-md-6">
                      <Form.Group controlId="request-origin">
                        <Form.Label>Origine *</Form.Label>
                        <Form.Select
                          value={form.origine}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              origine: event.target.value,
                            }))
                          }
                        >
                          {requestOrigins.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </div>

                    <div className="col-md-6">
                      <Form.Group controlId="request-motive">
                        <Form.Label>Motif *</Form.Label>
                        <Form.Select
                          value={form.motif}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              motif: event.target.value,
                            }))
                          }
                        >
                          {requestMotives.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </div>
                    {activeFields.map((field) => (
                      <div className="col-md-6" key={field.key}>
                        <Form.Group controlId={`request-field-${field.key}`}>
                          <Form.Label>
                            {field.libelle}{field.obligatoire ? ' *' : ''}
                          </Form.Label>
                          {renderField(field)}
                          {field.aide && <Form.Text>{field.aide}</Form.Text>}
                        </Form.Group>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </Modal.Body>

          <Modal.Footer>
            <Button onClick={onHide} variant="outline-secondary">
              Annuler
            </Button>
            <Button
              disabled={saving || !selectedCampaign || !selectedType}
              type="submit"
            >
              {saving ? (
                <Spinner animation="border" size="sm" />
              ) : editingRequest ? (
                'Renvoyer au contrôle'
              ) : (
                'Enregistrer le recensement'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal
        show={showPersonForm}
        onHide={() => setShowPersonForm(false)}
        centered
      >
        <Form onSubmit={createPerson}>
          <Modal.Header closeButton>
            <Modal.Title>Nouvelle personne</Modal.Title>
          </Modal.Header>

          <Modal.Body>
            {error && <Alert variant="danger">{error}</Alert>}
            {identityChecked && matchingPeople.length === 0 && (
              <Alert variant="success">Aucune correspondance trouvée avec les critères saisis.</Alert>
            )}
            {matchingPeople.length > 0 && (
              <Alert variant="warning">
                <strong>Correspondance(s) à vérifier manuellement</strong>
                <div className="d-grid gap-2 mt-2">
                  {matchingPeople.map((person) => (
                    <div className="d-flex align-items-center justify-content-between gap-2" key={person.id}>
                      <span>
                        {person.prenoms} {person.nom} · {person.identifiant_interne}
                        {person.doublons_potentiels?.length
                          ? ` · autres correspondances : ${person.doublons_potentiels.join(', ')}`
                          : ''}
                      </span>
                      <Button
                        onClick={() => {
                          setForm((current) => ({ ...current, personne: String(person.id) }))
                          setIdentityWarning(`Identité existante ${person.identifiant_interne} réutilisée. Vérifiez les informations du dossier avant soumission.`)
                          setShowPersonForm(false)
                        }}
                        size="sm"
                        type="button"
                        variant="outline-primary"
                      >
                        Réutiliser
                      </Button>
                    </div>
                  ))}
                </div>
                <Form.Check
                  className="mt-3"
                  checked={createAfterMatchReview}
                  label="J’ai vérifié ces résultats et confirme qu’il s’agit d’une nouvelle personne"
                  onChange={(event) => setCreateAfterMatchReview(event.target.checked)}
                />
              </Alert>
            )}
            <Button
              className="mb-3"
              disabled={creatingPerson}
              onClick={() => void verifyPersonIdentity()}
              type="button"
              variant="outline-primary"
            >
              {creatingPerson ? <Spinner animation="border" size="sm" /> : 'Vérifier si la personne existe'}
            </Button>

            <div className="row g-3">
              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Nom *</Form.Label>
                  <Form.Control
                    required
                    value={personForm.nom}
                    onChange={(event) => updatePersonForm('nom', event.target.value)}
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Prénoms *</Form.Label>
                  <Form.Control
                    required
                    value={personForm.prenoms}
                    onChange={(event) => updatePersonForm('prenoms', event.target.value)}
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Sexe</Form.Label>
                  <Form.Select
                    value={personForm.sexe}
                    onChange={(event) => updatePersonForm('sexe', event.target.value)}
                  >
                    <option value="">Non renseigné</option>
                    <option value="HOMME">Homme</option>
                    <option value="FEMME">Femme</option>
                    <option value="AUTRE">Autre</option>
                  </Form.Select>
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Date de naissance</Form.Label>
                  <Form.Control
                    type="date"
                    value={personForm.date_naissance}
                    onChange={(event) => updatePersonForm('date_naissance', event.target.value)}
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Lieu de naissance</Form.Label>
                  <Form.Control
                    value={personForm.lieu_naissance}
                    onChange={(event) => updatePersonForm('lieu_naissance', event.target.value)}
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Ville de résidence</Form.Label>
                  <Form.Control
                    value={personForm.ville_residence}
                    onChange={(event) => updatePersonForm('ville_residence', event.target.value)}
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Nationalité</Form.Label>
                  <Form.Control
                    value={personForm.nationalite}
                    onChange={(event) => updatePersonForm('nationalite', event.target.value)}
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Téléphone</Form.Label>
                  <Form.Control
                    type="tel"
                    value={personForm.telephone}
                    onChange={(event) => updatePersonForm('telephone', event.target.value)}
                  />
                </Form.Group>
              </div>

              <div className="col-12">
                <Form.Group>
                  <Form.Label>Adresse e-mail</Form.Label>
                  <Form.Control
                    type="email"
                    value={personForm.email}
                    onChange={(event) => updatePersonForm('email', event.target.value)}
                  />
                </Form.Group>
              </div>
              <div className="col-md-5">
                <Form.Group>
                  <Form.Label>Matricule / identifiant officiel</Form.Label>
                  <Form.Control
                    onChange={(event) => updatePersonForm('matricule', event.target.value)}
                    value={personForm.matricule}
                  />
                </Form.Group>
              </div>
              <div className="col-md-7">
                <Form.Group>
                  <Form.Label>Type d’identifiant</Form.Label>
                  <Form.Select
                    onChange={(event) => updatePersonForm(
                      'type_identifiant',
                      event.target.value as PersonForm['type_identifiant'],
                    )}
                    value={personForm.type_identifiant}
                  >
                    <option value="MATRICULE_ETUDIANT">Matricule étudiant</option>
                    <option value="MATRICULE_PROFESSIONNEL">Matricule professionnel</option>
                    <option value="IDENTIFIANT_EXTERNE">Autre identifiant officiel</option>
                  </Form.Select>
                </Form.Group>
              </div>
              <div className="col-12">
                <Form.Group>
                  <Form.Label>Photographie (JPEG/PNG, 5 Mo maximum)</Form.Label>
                  <Form.Control
                    accept="image/jpeg,image/png"
                    onChange={(event) => {
                      if (event.currentTarget instanceof HTMLInputElement) {
                        setPersonPhoto(event.currentTarget.files?.[0] ?? null)
                      }
                    }}
                    type="file"
                  />
                </Form.Group>
              </div>
            </div>
          </Modal.Body>

          <Modal.Footer>
            <Button
              variant="outline-secondary"
              onClick={() => setShowPersonForm(false)}
            >
              Annuler
            </Button>
            <Button
              disabled={
                creatingPerson ||
                !identityChecked ||
                (matchingPeople.length > 0 && !createAfterMatchReview)
              }
              type="submit"
            >
              {creatingPerson ? (
                <Spinner animation="border" size="sm" />
              ) : (
                'Enregistrer la personne'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  )
}

type RequestHistoryEntry = {
  type: string
  action: string
  details: string
  date: string
  acteur: string
}

type PersonHistoryEntry = {
  id: number
  action: string
  motif: string
  cree_le: string
  utilisateur: string
}

function RequestDetailsModal({
  request,
  person,
  cardType,
  campaign,
  onHide,
}: {
  request: CardRequest
  person?: PersonOption
  cardType?: CampaignCardType
  campaign?: Campaign
  onHide: () => void
}) {
  const [requestHistory, setRequestHistory] = useState<RequestHistoryEntry[]>([])
  const [personHistory, setPersonHistory] = useState<PersonHistoryEntry[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest<RequestHistoryEntry[]>(`/demandes-cartes/${request.id}/historique/`),
      person
        ? apiRequest<PersonHistoryEntry[]>(`/personnes/${person.id}/historique/`)
        : Promise.resolve([]),
    ]).then(([requestItems, personItems]) => {
      if (active) {
        setRequestHistory(requestItems ?? [])
        setPersonHistory(personItems ?? [])
      }
    }).catch((historyLoadError: unknown) => {
      if (active) setHistoryError(apiErrorMessage(historyLoadError))
    }).finally(() => {
      if (active) setHistoryLoading(false)
    })
    return () => { active = false }
  }, [request.id, person])

  const specificFields = Object.entries(request.informations_specifiques).map(
    ([code, value]) => ({
      label: cardType?.champs.find((field) => field.code === code)?.libelle ?? code,
      value: Array.isArray(value) ? value.join(', ') : String(value ?? '—'),
    }),
  )

  return (
    <Modal onHide={onHide} scrollable show size="lg">
      <Modal.Header closeButton>
        <Modal.Title>Dossier {request.reference}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div className="d-flex align-items-center gap-3 mb-4">
          {person?.photographie
            ? <img alt="" src={person.photographie} style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} />
            : <i aria-hidden="true" className="bi bi-person-circle fs-1 text-secondary" />}
          <div>
            <h2 className="h5 mb-1">{person ? `${person.prenoms} ${person.nom}` : `Personne #${request.personne}`}</h2>
            <div className="text-secondary">{person?.identifiant_interne ?? 'Identifiant indisponible'}</div>
          </div>
        </div>
        <dl className="row">
          <dt className="col-sm-4">Type de carte</dt><dd className="col-sm-8">{cardType?.nom ?? `Type #${request.type_carte}`}</dd>
          <dt className="col-sm-4">Campagne</dt><dd className="col-sm-8">{campaign?.nom ?? '—'}</dd>
          <dt className="col-sm-4">État</dt><dd className="col-sm-8">{requestStatusLabels[request.statut]}</dd>
          <dt className="col-sm-4">Source</dt><dd className="col-sm-8">{request.source_collecte}</dd>
          <dt className="col-sm-4">Agent responsable</dt><dd className="col-sm-8">{request.agent_responsable ?? '—'}</dd>
          <dt className="col-sm-4">Date de recensement</dt><dd className="col-sm-8">{request.date_demande}</dd>
          {person?.date_naissance && <><dt className="col-sm-4">Date de naissance</dt><dd className="col-sm-8">{person.date_naissance}</dd></>}
          {person?.telephone && <><dt className="col-sm-4">Téléphone</dt><dd className="col-sm-8">{person.telephone}</dd></>}
          {person?.email && <><dt className="col-sm-4">E-mail</dt><dd className="col-sm-8">{person.email}</dd></>}
        </dl>
        <h3 className="h6 mt-4">Informations spécifiques</h3>
        {specificFields.length === 0 ? <p className="text-secondary">Aucune information spécifique.</p> : (
          <dl className="row">
            {specificFields.map((field) => (
              <Fragment key={field.label}>
                <dt className="col-sm-4">{field.label}</dt><dd className="col-sm-8">{field.value || '—'}</dd>
              </Fragment>
            ))}
          </dl>
        )}
        <h3 className="h6 mt-4">Documents et fichiers</h3>
        {request.documents.length === 0 ? <p className="text-secondary">Aucun document joint.</p> : (
          <ul>
            {request.documents.map((document) => (
              <li key={document.id}>
                <a href={document.fichier} rel="noreferrer" target="_blank">
                  {document.libelle}
                </a>
                {document.champ_code && <span className="text-secondary"> · {document.champ_code}</span>}
              </li>
            ))}
          </ul>
        )}
        <h3 className="h6 mt-4">Historique</h3>
        {historyError && <Alert variant="danger">{historyError}</Alert>}
        {historyLoading ? <Spinner animation="border" size="sm" /> : (
          <div className="d-grid gap-2">
            {[...requestHistory.map((entry) => ({
              date: entry.date,
              title: `${entry.type} · ${entry.action}`,
              detail: [entry.details, entry.acteur].filter(Boolean).join(' · '),
            })), ...personHistory.map((entry) => ({
              date: entry.cree_le,
              title: `Identité · ${entry.action}`,
              detail: [entry.motif, entry.utilisateur].filter(Boolean).join(' · '),
            }))]
              .sort((left, right) => right.date.localeCompare(left.date))
              .map((entry, index) => (
                <div className="border-start border-2 ps-3 py-1" key={`${entry.date}-${index}`}>
                  <strong className="small">{entry.title}</strong>
                  <div className="small text-secondary">{new Date(entry.date).toLocaleString('fr-FR')}</div>
                  {entry.detail && <div className="small">{entry.detail}</div>}
                </div>
              ))}
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button onClick={onHide} variant="secondary">Fermer</Button>
      </Modal.Footer>
    </Modal>
  )
}

export function DemandesPage() {
  const { user } = useAuth()
  const canCreate = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'AGENT'
  const [items, setItems] = useState<CardRequest[]>([])
  const [people, setPeople] = useState<PersonOption[]>([])
  const [structures, setStructures] = useState<StructureOption[]>([])
  const [cardTypes, setCardTypes] = useState<CampaignCardType[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CardRequest | null>(null)
  const [viewing, setViewing] = useState<CardRequest | null>(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true

    const params = new URLSearchParams({
      page: String(page),
    })

    if (query) params.set('recherche', query)
    if (statusFilter) params.set('statut', statusFilter)

    Promise.all([
      apiRequest<PageResult<CardRequest>>(
        `/demandes-cartes/?${params}`,
      ),
      fetchAll<PersonOption>('/personnes/'),
      fetchAll<StructureOption>('/structures/'),
      fetchAll<CampaignCardType>('/types-cartes/'),
      fetchAll<Campaign>('/campagnes/'),
    ])
      .then(
        ([
          response,
          personItems,
          structureItems,
          types,
          campaignItems,
        ]) => {
          const pageData = requireData(response)

          if (!active) return

          setItems(pageData.results)
          setTotal(pageData.count)
          setPeople(personItems)
          setStructures(structureItems)
          setCardTypes(types)
          setCampaigns(campaignItems)
          setError(null)
        },
      )
      .catch((loadError: unknown) => {
        if (active) setError(apiErrorMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, query, statusFilter, refresh])

  const peopleById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  )

  const typeById = useMemo(
    () => new Map(cardTypes.map((type) => [type.id, type])),
    [cardTypes],
  )

  const campaignById = useMemo(
    () => new Map(campaigns.map((campaign) => [campaign.id, campaign])),
    [campaigns],
  )

  function addPerson(person: PersonOption) {
    setPeople((current) => [
      ...current.filter((item) => item.id !== person.id),
      person,
    ])
  }

  async function saved(
    request: CardRequest,
    files: File[],
    dynamicFiles: { champ_code: string; fichier: File }[],
  ) {
    setModalOpen(false)
    setEditing(null)
    setSuccess(`Demande ${request.reference} soumise.`)
    setError(null)

    const uploads = [
      ...files.map((fichier) => ({ fichier, champ_code: '' })),
      ...dynamicFiles,
    ]
    if (uploads.length > 0) {
      try {
        for (const upload of uploads) {
          const body = new FormData()
          body.set('demande', String(request.id))
          body.set('champ_code', upload.champ_code)
          body.set('libelle', upload.fichier.name)
          body.set('fichier', upload.fichier)

          requireData(
            await apiRequest('/documents-demandes/', {
              method: 'POST',
              body,
            }),
          )
        }

        setSuccess(
          `Demande ${request.reference} soumise avec ses documents.`,
        )
      } catch (uploadError) {
        setError(
          `La demande ${request.reference} est créée, mais au moins un document n'a pas été transmis : ${apiErrorMessage(uploadError)}`,
        )
      }
    }

    setLoading(true)
    setPage(1)
    setRefresh((current) => current + 1)
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextQuery = queryInput.trim()

    if (nextQuery !== query || page !== 1) {
      setLoading(true)
      setPage(1)
      setQuery(nextQuery)
    }
  }

  return (
    <div className="page-content">
      <PageHeading
        action={canCreate ? (
          <Button
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
          >
            <i className="bi bi-plus-lg me-2" aria-hidden="true" />
            Nouveau recensement
          </Button>
        ) : undefined}
        description="Collectez, consultez et suivez les personnes recensées dans les campagnes."
        title="Recensement"
      />

      {success && (
        <Alert
          dismissible
          onClose={() => setSuccess(null)}
          variant="success"
        >
          {success}
        </Alert>
      )}

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="reference-toolbar">
        <Form
          className="reference-search"
          onSubmit={submitSearch}
          role="search"
        >
          <i className="bi bi-search" aria-hidden="true" />
          <Form.Control
            aria-label="Rechercher une demande"
            onChange={(event) =>
              setQueryInput(event.target.value)
            }
            placeholder="Référence ou nom de personne…"
            value={queryInput}
          />
          <Button type="submit" variant="outline-primary">
            Rechercher
          </Button>
        </Form>

        <div className="d-flex align-items-center gap-3">
          <Form.Select
            aria-label="Filtrer les demandes par statut"
            onChange={(event) => {
              setLoading(true)
              setPage(1)
              setStatusFilter(event.target.value)
            }}
            value={statusFilter}
          >
            <option value="">Tous les statuts</option>
            {requestStatuses.map((status) => (
              <option key={status} value={status}>
                {requestStatusLabels[status]}
              </option>
            ))}
          </Form.Select>

          <span className="small text-secondary">
            {total} demande(s)
          </span>
        </div>
      </div>

      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Photo</th>
              <th>Référence / personne</th>
              <th>Identifiant interne</th>
              <th>Carte</th>
              <th>Campagne</th>
              <th>Motif</th>
              <th>Date</th>
              <th>Source</th>
              <th>Statut</th>
              <th>Documents</th>
              <th aria-label="Actions" />
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={11}>
                  <Spinner animation="border" size="sm" /> Chargement…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={11}>
                  Aucune demande trouvée.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const person = peopleById.get(item.personne)

                return (
                  <tr key={item.id}>
                    <td>
                      {person?.photographie ? (
                        <img
                          alt=""
                          src={person.photographie}
                          style={{
                            height: '44px',
                            width: '44px',
                            objectFit: 'cover',
                            borderRadius: '50%',
                          }}
                        />
                      ) : (
                        <div className="text-secondary text-center">
                          <i className="bi bi-person-circle fs-3" />
                        </div>
                      )}
                    </td>

                    <td>
                      <div className="table-primary-text">
                        {item.reference}
                      </div>
                      <div className="table-secondary-text">
                        {person
                          ? `${person.prenoms} ${person.nom}`
                          : `Personne #${item.personne}`}
                      </div>
                    </td>

                    <td className="table-code">
                      {person?.identifiant_interne ??
                        `Personne #${item.personne}`}
                    </td>

                    <td>
                      {typeById.get(item.type_carte)?.nom ??
                        `Type #${item.type_carte}`}
                    </td>

                    <td>
                      {item.campagne
                        ? campaignById.get(item.campagne)?.nom ??
                          `#${item.campagne}`
                        : '—'}
                    </td>

                    <td>
                      {requestMotives.find(
                        ([value]) => value === item.motif,
                      )?.[1] ?? item.motif}
                    </td>

                    <td>{item.date_demande}</td>

                    <td>
                      {{
                        AGENT: 'Agent',
                        MOBILE: 'Mobile',
                        WEB_PUBLIC: 'Web',
                        ADMINISTRATION: 'Administration',
                      }[item.source_collecte] ??
                        item.source_collecte}
                    </td>

                    <td>
                      <Badge
                        bg={
                          ['VALIDEE', 'CONVERTIE'].includes(item.statut)
                            ? 'success-subtle'
                            : ['REFUSEE', 'ANNULEE'].includes(item.statut)
                              ? 'danger-subtle'
                              : 'light'
                        }
                        text={
                          ['VALIDEE', 'CONVERTIE'].includes(item.statut)
                            ? 'success'
                            : ['REFUSEE', 'ANNULEE'].includes(item.statut)
                              ? 'danger'
                              : 'secondary'
                        }
                      >
                        {requestStatusLabels[item.statut]}
                      </Badge>
                    </td>

                    <td>
                      {item.documents.length === 0 ? (
                        '—'
                      ) : (
                        <div className="d-grid gap-1">
                          {item.documents.map((document) => (
                            <a
                              href={document.fichier}
                              key={document.id}
                              rel="noreferrer"
                              target="_blank"
                            >
                              {document.libelle}
                            </a>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="text-end">
                      <Button
                        className="me-2"
                        onClick={() => setViewing(item)}
                        size="sm"
                        variant="outline-secondary"
                      >
                        Détails
                      </Button>
                      {item.statut === 'A_CORRIGER' && (
                        <Button
                          onClick={() => {
                            setEditing(item)
                            setModalOpen(false)
                          }}
                          size="sm"
                          variant="outline-primary"
                        >
                          Compléter
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </Table>

        <PaginationControls
          onChange={(nextPage) => {
            setLoading(true)
            setPage(nextPage)
          }}
          page={page}
          pageSize={pageSize}
          total={total}
        />
      </div>

      {(modalOpen || editing) && (
        <RequestModal
          key={editing?.id ?? 'new-request'}
          campaigns={campaigns}
          cardTypes={cardTypes}
          onHide={() => {
            setModalOpen(false)
            setEditing(null)
          }}
          onSaved={saved}
          onPersonCreated={addPerson}
          people={people}
          structures={structures}
          request={editing ?? undefined}
        />
      )}
      {viewing && (
        <RequestDetailsModal
          campaign={campaignById.get(viewing.campagne ?? -1)}
          cardType={typeById.get(viewing.type_carte)}
          onHide={() => setViewing(null)}
          person={peopleById.get(viewing.personne)}
          request={viewing}
        />
      )}
    </div>
  )
}
