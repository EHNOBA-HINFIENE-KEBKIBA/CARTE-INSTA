
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import {
  Accordion,
  Alert,
  Badge,
  Button,
  Collapse,
  Form,
  Modal,
  ProgressBar,
  Spinner,
  Table,
} from 'react-bootstrap'

import { apiRequest } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { PaginationControls } from '../../shared/components/PaginationControls'
import { apiErrorMessage, type PageResult } from './api'
import { inferStructureFieldType } from './structureFieldType'

import {
  cardFieldTypeLabels,
  structureTypeLabels,
  type CardField,
  type CardFieldType,
  type CardType,
  type StructureConfiguration,
  type StructureModel,
  type StructureType,
} from './types'

import './TypesCartesPage.css'

function fieldsUidFallback(index: number): string {
  return `champ-${index}`
}

const PAGE_SIZE = 25

const CARD_CATEGORIES = [
  { value: 'ETUDIANTE', label: 'Carte étudiante' },
  { value: 'CHAMBRE_DELEGUES', label: 'Chambre des délégués' },
  { value: 'RESPONSABLE_ETUDIANT', label: 'Responsable étudiant' },
  { value: 'CLUB', label: 'Carte de club' },
  { value: 'ASSOCIATION', label: 'Carte d’association' },
  { value: 'COMMISSION', label: 'Carte de commission' },
  { value: 'PERSONNEL', label: 'Carte du personnel' },
  { value: 'TEMPORAIRE', label: 'Carte temporaire' },
  { value: 'PERSONNALISEE', label: 'Type personnalisé' },
] as const

const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  CARD_CATEGORIES.map(({ value, label }) => [value, label]),
)

const CHOICE_FIELD_TYPES: CardFieldType[] = [
  'LISTE',
  'CHOIX_UNIQUE',
  'CHOIX_MULTIPLE',
]

type StructureLevel = {
  code: string
  label: string
  type_structure: StructureType
}

type EditableField = CardField & { uid: string }

type TypeCarteForm = {
  nom: string
  code: string
  description: string
  categorie: CardType['categorie']
  photographie_obligatoire: boolean
  documents_obligatoires: boolean
  duree_validite_jours: string
  actif: boolean
}

type StructureConfigurationPayload = {
  type_carte: number
  modele_origine: number
  niveaux_personnalises: StructureLevel[]
  actif: boolean
}

type PaginatedResponse<T> = {
  count: number
  next: string | null
  results: T[]
}

let fieldUidCounter = 0

function newFieldUid(): string {
  fieldUidCounter += 1
  return `field-${fieldUidCounter}`
}

async function fetchAllPages<T>(endpoint: string): Promise<T[]> {
  const results: T[] = []

  for (let page = 1; page <= 100; page += 1) {
    const separator = endpoint.includes('?') ? '&' : '?'
    const response = await apiRequest<PaginatedResponse<T> | T[]>(
      `${endpoint}${separator}page=${page}`,
    )

    if (Array.isArray(response)) return response

    if (!response || !Array.isArray(response.results)) {
      throw new Error(`Réponse invalide reçue depuis ${endpoint}`)
    }

    results.push(...response.results)

    if (!response.next || results.length >= response.count) break
  }

  return results
}

function createField(order: number): EditableField {
  return {
    uid: newFieldUid(),
    libelle: '',
    code: '',
    type_champ: 'TEXTE',
    type_structure: '',
    obligatoire: false,
    aide: '',
    valeur_defaut: '',
    longueur_minimale: null,
    longueur_maximale: null,
    ordre_affichage: order,
    visible_export: true,
    afficher_sur_carte: false,
    options: [],
    actif: true,
  }
}

function createForm(item: CardType | null): TypeCarteForm {
  return {
    nom: item?.nom ?? '',
    code: item?.code ?? '',
    description: item?.description ?? '',
    categorie: item?.categorie ?? 'PERSONNALISEE',
    photographie_obligatoire: item?.photographie_obligatoire ?? false,
    documents_obligatoires: item?.documents_obligatoires ?? false,
    duree_validite_jours:
      item?.duree_validite_jours != null
        ? String(item.duree_validite_jours)
        : '',
    actif: item?.actif ?? true,
  }
}

function normalizeCode(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^([0-9])/, '_$1')
    .toLowerCase()
}

function nextLevelNumber(levels: StructureLevel[]): number {
  let number = levels.length + 1

  while (levels.some((level) => level.code === `niveau_${number}`)) {
    number += 1
  }

  return number
}

function validateFields(fields: CardField[]): string | null {
  const activeFields = fields.filter((field) => field.actif)
  const codes = new Set<string>()

  for (const field of activeFields) {
    if (!field.libelle.trim()) {
      return 'Chaque champ actif doit avoir un libellé.'
    }

    if (!field.code.trim()) {
      return `Le champ « ${field.libelle} » doit avoir un code technique.`
    }

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(field.code.trim())) {
      return `Le code « ${field.code} » est invalide. Utilisez des lettres, chiffres et tirets bas, sans espace.`
    }

    const code = field.code.trim().toLowerCase()

    if (codes.has(code)) {
      return `Le code « ${field.code} » est utilisé plusieurs fois.`
    }

    codes.add(code)

    if (
      CHOICE_FIELD_TYPES.includes(field.type_champ) &&
      !field.options.some((option) => option.trim())
    ) {
      return `Le champ « ${field.libelle} » doit posséder au moins une option.`
    }

    if (field.type_champ === 'STRUCTURE' && !field.type_structure) {
      return `Choisissez le type de structure associé au champ « ${field.libelle} ».`
    }

    if (
      field.longueur_minimale !== null &&
      field.longueur_maximale !== null &&
      field.longueur_minimale > field.longueur_maximale
    ) {
      return `La longueur minimale du champ « ${field.libelle} » ne peut pas dépasser sa longueur maximale.`
    }

    if (field.longueur_minimale !== null && field.longueur_minimale < 0) {
      return `La longueur minimale du champ « ${field.libelle} » est invalide.`
    }

    if (field.longueur_maximale !== null && field.longueur_maximale < 1) {
      return `La longueur maximale du champ « ${field.libelle} » est invalide.`
    }
  }

  return null
}

function validateStructureLevels(levels: StructureLevel[]): string | null {
  const codes = new Set<string>()

  for (const level of levels) {
    if (!level.label.trim()) {
      return 'Chaque niveau de structure doit avoir un libellé.'
    }

    if (!level.code.trim()) {
      return `Le niveau « ${level.label} » doit avoir un code.`
    }

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(level.code)) {
      return `Le code du niveau « ${level.label} » est invalide.`
    }

    const code = level.code.toLowerCase()

    if (codes.has(code)) {
      return `Le code « ${level.code} » est utilisé plusieurs fois dans la structure.`
    }

    codes.add(code)
  }

  return null
}

/* -------------------------------------------------------------------------- */
/* Modale de création et de modification                                      */
/* -------------------------------------------------------------------------- */

function TypeCarteModal({
  item,
  models,
  configuration,
  onHide,
  onSaved,
}: {
  item: CardType | null
  models: StructureModel[]
  configuration: StructureConfiguration | null
  onHide: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState<TypeCarteForm>(() => createForm(item))

  const [fields, setFields] = useState<EditableField[]>(() =>
    item?.champs.map((field) => ({
      ...field,
      uid: newFieldUid(),
      type_structure: field.type_structure || inferStructureFieldType(field.code, field.libelle) || '',
      options: [...field.options],
    })) ?? [],
  )

  const [completedFields, setCompletedFields] = useState<string[]>(() =>
    item?.champs.map((_, index) => fieldsUidFallback(index)) ?? [],
  )

  const [openFields, setOpenFields] = useState<string[]>([])

  const [selectedModelId, setSelectedModelId] = useState(
    configuration?.actif ? String(configuration.modele_origine) : '',
  )

  const [levels, setLevels] = useState<StructureLevel[]>(() =>
    configuration?.actif
      ? configuration.niveaux_personnalises.map((level) => ({ ...level }))
      : [],
  )

  const [savedTypeId, setSavedTypeId] = useState<number | null>(
    item?.id ?? null,
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedModel = useMemo(
    () => models.find((model) => String(model.id) === selectedModelId) ?? null,
    [models, selectedModelId],
  )

  // Les champs existants sont considérés comme terminés à leur chargement.
  useEffect(() => {
    setCompletedFields((current) => {
      const existing = fields
        .filter((field) => item?.champs.some(
          (savedField) =>
            savedField.code === field.code &&
            savedField.libelle === field.libelle,
        ))
        .map((field) => field.uid)

      return Array.from(new Set([...current, ...existing]))
    })
  }, []) // Initialisation uniquement à l'ouverture de la modale.

  const activeFieldsCount = fields.filter((field) => field.actif).length
  const completedActiveFieldsCount = fields.filter(
    (field) => field.actif && completedFields.includes(field.uid),
  ).length
  const remainingFieldsCount =
    activeFieldsCount - completedActiveFieldsCount

  const progress =
    activeFieldsCount === 0
      ? 100
      : Math.round(
          (completedActiveFieldsCount / activeFieldsCount) * 100,
        )

  function updateForm<K extends keyof TypeCarteForm>(
    key: K,
    value: TypeCarteForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function updateField<K extends keyof CardField>(
    uid: string,
    key: K,
    value: CardField[K],
  ) {
    setFields((current) =>
      current.map((field) =>
        field.uid === uid ? { ...field, [key]: value } : field,
      ),
    )
    setCompletedFields((current) =>
      current.filter((id) => id !== uid),
    )
  }

  function updateFieldIdentity(
    uid: string,
    key: 'libelle' | 'code',
    value: string,
  ) {
    setFields((current) =>
      current.map((field) => {
        if (field.uid !== uid) return field
        const updated = { ...field, [key]: value }
        return field.type_champ === 'STRUCTURE' && !field.type_structure
          ? {
              ...updated,
              type_structure: inferStructureFieldType(updated.code, updated.libelle) ?? '',
            }
          : updated
      }),
    )
    setCompletedFields((current) => current.filter((id) => id !== uid))
  }

  function updateFieldType(uid: string, type: CardFieldType) {
    setFields((current) =>
      current.map((field) => {
        if (field.uid !== uid) return field
        if (type === 'STRUCTURE') {
          return {
            ...field,
            type_champ: type,
            type_structure:
              field.type_structure ||
              inferStructureFieldType(field.code, field.libelle) ||
              '',
            options: [],
            valeur_defaut: '',
          }
        }
        return { ...field, type_champ: type, type_structure: '' }
      }),
    )
    setCompletedFields((current) => current.filter((id) => id !== uid))
  }

  function updateLevel<K extends keyof StructureLevel>(
    index: number,
    key: K,
    value: StructureLevel[K],
  ) {
    setLevels((current) =>
      current.map((level, currentIndex) =>
        currentIndex === index ? { ...level, [key]: value } : level,
      ),
    )
  }

  function toggleOpen(uid: string) {
    setOpenFields((current) =>
      current.includes(uid)
        ? current.filter((id) => id !== uid)
        : [...current, uid],
    )
  }

  function toggleFieldCompletion(uid: string) {
    const field = fields.find((entry) => entry.uid === uid)
    if (!field) return

    if (completedFields.includes(uid)) {
      setCompletedFields((current) =>
        current.filter((id) => id !== uid),
      )
      setOpenFields((current) =>
        current.includes(uid) ? current : [...current, uid],
      )
      return
    }

    const validationError = validateFields([field])
    if (validationError) {
      setError(validationError)
      return
    }

    const duplicateCode = fields.some(
      (other) =>
        other.uid !== uid &&
        other.actif &&
        field.actif &&
        other.code.trim().toLowerCase() ===
          field.code.trim().toLowerCase(),
    )

    if (duplicateCode) {
      setError(`Le code « ${field.code} » est déjà utilisé par un autre champ.`)
      return
    }

    setError(null)
    setCompletedFields((current) => [...current, uid])
    setOpenFields((current) => current.filter((id) => id !== uid))
  }

  function addField() {
    const field = createField(fields.length + 1)
    setFields((current) => [...current, field])
    setOpenFields((current) => [...current, field.uid])
    setError(null)
  }

  function removeField(uid: string) {
    setFields((current) => current.filter((field) => field.uid !== uid))
    setCompletedFields((current) => current.filter((id) => id !== uid))
    setOpenFields((current) => current.filter((id) => id !== uid))
  }

  function selectModel(value: string) {
    setSelectedModelId(value)

    const model = models.find((entry) => String(entry.id) === value)

    if (!model) {
      setLevels([])
      return
    }

    if (
      configuration &&
      String(configuration.modele_origine) === value
    ) {
      setLevels(
        configuration.niveaux_personnalises.map((level) => ({ ...level })),
      )
      return
    }

    setLevels(model.niveaux.map((level) => ({ ...level })))
  }

  function addLevel() {
    const number = nextLevelNumber(levels)

    setLevels((current) => [
      ...current,
      {
        code: `niveau_${number}`,
        label: `Nouveau niveau ${number}`,
        type_structure: 'ORGANISATION',
      },
    ])
  }

  function removeLevel(index: number) {
    setLevels((current) =>
      current.filter((_, currentIndex) => currentIndex !== index),
    )
  }

  async function saveStructureConfiguration(typeCarteId: number) {
    if (!selectedModelId) {
      if (configuration?.id && configuration.actif) {
        await apiRequest(
          `/configurations-structures/${configuration.id}/`,
          {
            method: 'PATCH',
            body: JSON.stringify({ actif: false }),
          },
        )
      }
      return
    }

    const structureError = validateStructureLevels(levels)
    if (structureError) throw new Error(structureError)

    const payload: StructureConfigurationPayload = {
      type_carte: typeCarteId,
      modele_origine: Number(selectedModelId),
      niveaux_personnalises: levels,
      actif: true,
    }

    if (configuration?.id) {
      await apiRequest(
        `/configurations-structures/${configuration.id}/`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      )
    } else {
      await apiRequest('/configurations-structures/', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const nom = form.nom.trim()
    const code = form.code.trim()

    if (!nom || !code) {
      setError('Le nom et le code du type de carte sont obligatoires.')
      return
    }

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(code)) {
      setError(
        'Le code du type de carte est invalide. Utilisez des lettres, chiffres et tirets bas, sans espace.',
      )
      return
    }

    if (
      form.duree_validite_jours &&
      (!Number.isInteger(Number(form.duree_validite_jours)) ||
        Number(form.duree_validite_jours) < 1)
    ) {
      setError(
        'La durée de validité doit être un nombre entier supérieur à zéro.',
      )
      return
    }

    const fieldError = validateFields(fields)
    if (fieldError) {
      setError(fieldError)
      return
    }

    const unfinishedFields = fields.filter(
      (field) => field.actif && !completedFields.includes(field.uid),
    )

    if (unfinishedFields.length > 0) {
      setOpenFields((current) =>
        Array.from(
          new Set([
            ...current,
            ...unfinishedFields.map((field) => field.uid),
          ]),
        ),
      )
      setError(
        `Il reste ${unfinishedFields.length} champ(s) actif(s) à terminer. Clique sur « Terminer » avant l'enregistrement.`,
      )
      return
    }

    const structureError = selectedModelId
      ? validateStructureLevels(levels)
      : null

    if (structureError) {
      setError(structureError)
      return
    }

    setSaving(true)

    try {
      const payload = {
        ...form,
        nom,
        code,
        duree_validite_jours: form.duree_validite_jours
          ? Number(form.duree_validite_jours)
          : null,
        champs: fields
          .filter(
            (field) =>
              field.actif || (field.libelle.trim() && field.code.trim()),
          )
          .map(({ id: _id, uid: _uid, ...field }) => ({
            ...field,
            libelle: field.libelle.trim(),
            code: field.code.trim(),
            aide: field.aide.trim(),
            options: field.options
              .map((option) => option.trim())
              .filter(Boolean),
          })),
      }

      let typeCarteId: number

      if (savedTypeId) {
        await apiRequest(`/types-cartes/${savedTypeId}/`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        typeCarteId = savedTypeId
      } else {
        const created = await apiRequest<CardType>(
          '/types-cartes/',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        )

        if (!created?.id) {
          throw new Error(
            'Le type de carte a été envoyé, mais son identifiant n’a pas été retourné par le serveur.',
          )
        }

        setSavedTypeId(created.id)
        typeCarteId = created.id
      }

      await saveStructureConfiguration(typeCarteId)
      onSaved()
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  function handleHeaderKey(
    event: KeyboardEvent<HTMLDivElement>,
    uid: string,
  ) {
    if (event.target !== event.currentTarget) return

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleOpen(uid)
    }
  }

  return (
    <Modal
      show
      onHide={onHide}
      scrollable
      size="xl"
      fullscreen="md-down"
      className="ct-modal"
      backdrop={saving ? 'static' : true}
      keyboard={!saving}
    >
      <Form noValidate onSubmit={submit}>
        <Modal.Header closeButton={!saving}>
          <Modal.Title className="ct-modal-title">
            <span className="ct-modal-icon">
              <i className="bi bi-credit-card-2-front" aria-hidden="true" />
            </span>
            <span>
              <strong>
                {item ? 'Modifier le type de carte' : 'Nouveau type de carte'}
              </strong>
              <small>
                Définissez les informations, la structure et les champs à collecter.
              </small>
            </span>
          </Modal.Title>
        </Modal.Header>

        <Modal.Body>
          {error && (
            <Alert
              variant="danger"
              dismissible
              onClose={() => setError(null)}
            >
              {error}
            </Alert>
          )}

          <section className="ct-section">
            <div className="ct-section-heading">
              <span className="ct-section-number">01</span>
              <div>
                <h3 className="ct-section-title">Informations générales</h3>
                <p className="ct-section-help">
                  Nom, code et règles de base de ce type de carte.
                </p>
              </div>
            </div>

            <div className="row g-3">
              <div className="col-md-6">
                <Form.Group controlId="card-type-name">
                  <Form.Label>Nom du type de carte *</Form.Label>
                  <Form.Control
                    autoFocus
                    maxLength={150}
                    required
                    value={form.nom}
                    onChange={(event) => updateForm('nom', event.target.value)}
                    placeholder="Ex. : Carte étudiante"
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group controlId="card-type-code">
                  <Form.Label>Code unique *</Form.Label>
                  <Form.Control
                    maxLength={50}
                    required
                    value={form.code}
                    onChange={(event) => updateForm('code', event.target.value)}
                    placeholder="CARTE_ETUDIANTE"
                  />
                  <Form.Text>
                    Identifiant technique sans espace.
                  </Form.Text>
                </Form.Group>
              </div>

              <div className="col-12">
                <Form.Group controlId="card-type-description">
                  <Form.Label>Description</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={3}
                    value={form.description}
                    onChange={(event) =>
                      updateForm('description', event.target.value)
                    }
                    placeholder="Décrivez brièvement l'utilisation de cette carte..."
                  />
                </Form.Group>
              </div>

              <div className="col-md-4">
                <Form.Group controlId="card-type-category">
                  <Form.Label>Catégorie *</Form.Label>
                  <Form.Select
                    value={form.categorie}
                    onChange={(event) =>
                      updateForm(
                        'categorie',
                        event.target.value as CardType['categorie'],
                      )
                    }
                  >
                    {CARD_CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </div>

              <div className="col-md-4">
                <Form.Group controlId="card-type-validity">
                  <Form.Label>Validité (jours)</Form.Label>
                  <Form.Control
                    min={1}
                    type="number"
                    value={form.duree_validite_jours}
                    onChange={(event) =>
                      updateForm('duree_validite_jours', event.target.value)
                    }
                    placeholder="Ex. : 365"
                  />
                  <Form.Text>
                    Vide = validité non limitée.
                  </Form.Text>
                </Form.Group>
              </div>

              <div className="col-md-4 d-flex align-items-center pt-3">
                <Form.Check
                  type="switch"
                  checked={form.actif}
                  id="card-type-active"
                  label="Type de carte actif"
                  onChange={(event) =>
                    updateForm('actif', event.target.checked)
                  }
                />
              </div>

              <div className="col-12">
                <div className="ct-options-panel">
                  <strong className="ct-options-title">
                    Exigences du dossier
                  </strong>
                  <div className="d-flex flex-wrap gap-4">
                    <Form.Check
                      checked={form.photographie_obligatoire}
                      id="card-photo-required"
                      label="Photographie obligatoire"
                      onChange={(event) =>
                        updateForm(
                          'photographie_obligatoire',
                          event.target.checked,
                        )
                      }
                    />
                    <Form.Check
                      checked={form.documents_obligatoires}
                      id="card-documents-required"
                      label="Documents justificatifs obligatoires"
                      onChange={(event) =>
                        updateForm(
                          'documents_obligatoires',
                          event.target.checked,
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="ct-section">
            <div className="ct-section-heading">
              <span className="ct-section-number">02</span>
              <div>
                <h3 className="ct-section-title">Structure associée</h3>
                <p className="ct-section-help">
                  Organisez les personnes recensées selon une hiérarchie.
                  Cette association est facultative.
                </p>
              </div>
            </div>

            <Form.Group controlId="card-type-structure-model">
              <Form.Label>Modèle de structure</Form.Label>
              <Form.Select
                value={selectedModelId}
                onChange={(event) => selectModel(event.target.value)}
              >
                <option value="">Aucun modèle de structure</option>
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.nom}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>

            {selectedModel && (
              <Accordion className="ct-structure-accordion mt-3">
                <Accordion.Item eventKey="structure">
                  <Accordion.Header>
                    <div className="d-flex align-items-center flex-wrap gap-2">
                      <strong>{selectedModel.nom}</strong>
                      <Badge bg="info">
                        {levels.length} niveau{levels.length > 1 ? 'x' : ''}
                      </Badge>
                      <span className="small text-secondary">
                        Afficher ou masquer les niveaux
                      </span>
                    </div>
                  </Accordion.Header>

                  <Accordion.Body>
                    <p className="text-secondary small mb-3">
                      {selectedModel.description || 'Aucune description.'}
                    </p>

                    {levels.length === 0 && (
                      <Alert variant="light">
                        Ce modèle ne contient aucun niveau. Vous pouvez en ajouter.
                      </Alert>
                    )}

                    {levels.map((level, index) => (
                      <div
                        className="ct-level-row"
                        key={`${level.code}-${index}`}
                      >
                        <div className="ct-level-index">{index + 1}</div>

                        <div className="row g-2 flex-grow-1">
                          <div className="col-md-4">
                            <Form.Group controlId={`structure-level-label-${index}`}>
                              <Form.Label>Nom du niveau</Form.Label>
                              <Form.Control
                                maxLength={100}
                                value={level.label}
                                onChange={(event) =>
                                  updateLevel(index, 'label', event.target.value)
                                }
                              />
                            </Form.Group>
                          </div>

                          <div className="col-md-3">
                            <Form.Group controlId={`structure-level-code-${index}`}>
                              <Form.Label>Code</Form.Label>
                              <Form.Control
                                maxLength={50}
                                value={level.code}
                                onChange={(event) =>
                                  updateLevel(
                                    index,
                                    'code',
                                    normalizeCode(event.target.value),
                                  )
                                }
                              />
                            </Form.Group>
                          </div>

                          <div className="col-md-4">
                            <Form.Group controlId={`structure-level-type-${index}`}>
                              <Form.Label>Type de structure</Form.Label>
                              <Form.Select
                                value={level.type_structure}
                                onChange={(event) =>
                                  updateLevel(
                                    index,
                                    'type_structure',
                                    event.target.value as StructureType,
                                  )
                                }
                              >
                                {Object.entries(structureTypeLabels).map(
                                  ([value, label]) => (
                                    <option key={value} value={value}>
                                      {label}
                                    </option>
                                  ),
                                )}
                              </Form.Select>
                            </Form.Group>
                          </div>
                        </div>

                        <Button
                          type="button"
                          aria-label={`Supprimer le niveau ${level.label}`}
                          onClick={() => removeLevel(index)}
                          variant="outline-danger"
                          className="ct-icon-button"
                        >
                          <i className="bi bi-trash" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}

                    <Button
                      type="button"
                      onClick={addLevel}
                      variant="outline-primary"
                      size="sm"
                    >
                      <i className="bi bi-plus-lg me-2" aria-hidden="true" />
                      Ajouter un niveau
                    </Button>

                    <div className="ct-info-note mt-3">
                      <i className="bi bi-info-circle" aria-hidden="true" />
                      Les modifications concernent uniquement la configuration
                      de ce type de carte. Le modèle d'origine reste inchangé.
                    </div>
                  </Accordion.Body>
                </Accordion.Item>
              </Accordion>
            )}
          </section>

          <section className="ct-section">
            <div className="ct-fields-heading">
              <div className="ct-section-heading mb-0">
                <span className="ct-section-number">03</span>
                <div>
                  <h3 className="ct-section-title">Champs spécifiques</h3>
                  <p className="ct-section-help">
                    Définissez les informations supplémentaires à collecter.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                onClick={addField}
                variant="primary"
                size="sm"
              >
                <i className="bi bi-plus-lg me-2" aria-hidden="true" />
                Ajouter un champ
              </Button>
            </div>

            {activeFieldsCount > 0 && (
              <div className="ct-progress-panel">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="fw-semibold small">
                    Progression de configuration
                  </span>
                  <span className="small text-secondary">
                    {completedActiveFieldsCount}/{activeFieldsCount} terminé(s)
                  </span>
                </div>
                <ProgressBar
                  aria-label="Champs terminés"
                  now={progress}
                  variant={remainingFieldsCount === 0 ? 'success' : 'info'}
                />
              </div>
            )}

            {fields.length > 0 && (
              <div className="ct-field-toolbar">
                <span className="small text-secondary">
                  {fields.length} champ{fields.length > 1 ? 's' : ''} configuré
                  {fields.length > 1 ? 's' : ''}
                </span>
                <div className="d-flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-secondary"
                    onClick={() => setOpenFields(fields.map((field) => field.uid))}
                  >
                    Tout déplier
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-secondary"
                    onClick={() => setOpenFields([])}
                  >
                    Tout replier
                  </Button>
                </div>
              </div>
            )}

            {fields.length === 0 && (
              <div className="ct-empty-fields">
                <i className="bi bi-ui-checks-grid" aria-hidden="true" />
                <strong>Aucun champ spécifique</strong>
                <span>
                  Vous pouvez ajouter des champs pour collecter des informations
                  propres à ce type de carte.
                </span>
                <Button type="button" onClick={addField} variant="outline-primary">
                  <i className="bi bi-plus-lg me-2" aria-hidden="true" />
                  Ajouter le premier champ
                </Button>
              </div>
            )}

            {fields.map((field, index) => {
              const isCompleted = completedFields.includes(field.uid)
              const isOpen = openFields.includes(field.uid)

              const stateClass = !field.actif
                ? 'is-inactive'
                : isCompleted
                  ? 'is-done'
                  : 'is-todo'

              return (
                <div
                  className={`ct-field-card ${stateClass}`}
                  key={field.uid}
                >
                  <div
                    aria-controls={`field-body-${field.uid}`}
                    aria-expanded={isOpen}
                    className="ct-field-header"
                    onClick={() => toggleOpen(field.uid)}
                    onKeyDown={(event) => handleHeaderKey(event, field.uid)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="ct-field-title">
                      <i
                        className={`bi bi-chevron-right ct-chevron ${
                          isOpen ? 'is-open' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <strong className="ct-field-name">
                        {field.libelle.trim() || `Nouveau champ ${index + 1}`}
                      </strong>
                      <Badge bg="light" text="dark" className="border">
                        {cardFieldTypeLabels[field.type_champ] ?? field.type_champ}
                      </Badge>
                      {field.type_champ === 'STRUCTURE' && field.type_structure && (
                        <Badge bg="info-subtle" text="info-emphasis">
                          {structureTypeLabels[field.type_structure]}
                        </Badge>
                      )}
                      {field.obligatoire && (
                        <Badge bg="danger-subtle" text="danger-emphasis">
                          Obligatoire
                        </Badge>
                      )}
                      {!field.actif && <Badge bg="secondary">Inactif</Badge>}
                      {field.actif && isCompleted && (
                        <Badge bg="success">
                          <i className="bi bi-check-circle me-1" aria-hidden="true" />
                          Terminé
                        </Badge>
                      )}
                      {field.actif && !isCompleted && (
                        <Badge bg="warning" text="dark">
                          À terminer
                        </Badge>
                      )}
                    </div>

                    <div className="ct-field-actions">
                      <Button
                        type="button"
                        size="sm"
                        variant={isCompleted ? 'outline-secondary' : 'success'}
                        onClick={(event) => {
                          event.stopPropagation()
                          toggleFieldCompletion(field.uid)
                        }}
                      >
                        <i
                          className={`bi ${
                            isCompleted ? 'bi-pencil' : 'bi-check-lg'
                          } me-1`}
                          aria-hidden="true"
                        />
                        {isCompleted ? 'Modifier' : 'Terminer'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline-danger"
                        onClick={(event) => {
                          event.stopPropagation()
                          removeField(field.uid)
                        }}
                      >
                        <i className="bi bi-trash me-1" aria-hidden="true" />
                        Retirer
                      </Button>
                    </div>
                  </div>

                  <Collapse in={isOpen} mountOnEnter unmountOnExit>
                    <div id={`field-body-${field.uid}`}>
                      <div className="ct-field-body">
                        <div className="row g-3">
                          <div className="col-md-4">
                            <Form.Group controlId={`field-label-${field.uid}`}>
                              <Form.Label>Libellé *</Form.Label>
                              <Form.Control
                                maxLength={150}
                                required={field.actif}
                                value={field.libelle}
                                onChange={(event) =>
                                  updateFieldIdentity(field.uid, 'libelle', event.target.value)
                                }
                                placeholder="Ex. : Numéro matricule"
                              />
                            </Form.Group>
                          </div>

                          <div className="col-md-4">
                            <Form.Group controlId={`field-code-${field.uid}`}>
                              <Form.Label>Code technique *</Form.Label>
                              <Form.Control
                                maxLength={100}
                                required={field.actif}
                                value={field.code}
                                onChange={(event) =>
                                  updateFieldIdentity(
                                    field.uid,
                                    'code',
                                    normalizeCode(event.target.value),
                                  )
                                }
                                placeholder="matricule"
                              />
                            </Form.Group>
                          </div>

                          <div className="col-md-4">
                            <Form.Group controlId={`field-type-${field.uid}`}>
                              <Form.Label>Type de champ *</Form.Label>
                              <Form.Select
                                value={field.type_champ}
                                onChange={(event) =>
                                  updateFieldType(field.uid, event.target.value as CardFieldType)
                                }
                              >
                                {Object.entries(cardFieldTypeLabels).map(
                                  ([value, label]) => (
                                    <option key={value} value={value}>
                                      {label}
                                    </option>
                                  ),
                                )}
                              </Form.Select>
                            </Form.Group>
                          </div>

                          {field.type_champ === 'STRUCTURE' && (
                            <div className="col-md-6">
                              <Form.Group controlId={`field-structure-type-${field.uid}`}>
                                <Form.Label>Structure à sélectionner *</Form.Label>
                                <Form.Select
                                  onChange={(event) =>
                                    updateField(
                                      field.uid,
                                      'type_structure',
                                      event.target.value as StructureType | '',
                                    )
                                  }
                                  required={field.actif}
                                  value={field.type_structure ?? ''}
                                >
                                  <option value="">Choisir le type de structure</option>
                                  {Object.entries(structureTypeLabels).map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                  ))}
                                </Form.Select>
                                <Form.Text>
                                  Les choix du formulaire viendront des structures actives configurées pour ce type de carte.
                                </Form.Text>
                              </Form.Group>
                            </div>
                          )}

                          <div className="col-12">
                            <Form.Group controlId={`field-help-${field.uid}`}>
                              <Form.Label>
                                Aide affichée dans le formulaire
                              </Form.Label>
                              <Form.Control
                                maxLength={300}
                                value={field.aide}
                                onChange={(event) =>
                                  updateField(field.uid, 'aide', event.target.value)
                                }
                                placeholder="Indication destinée à la personne qui remplit le formulaire..."
                              />
                            </Form.Group>
                          </div>

                          {CHOICE_FIELD_TYPES.includes(field.type_champ) && (
                            <div className="col-12">
                              <Form.Group controlId={`field-options-${field.uid}`}>
                                <Form.Label>
                                  Options (une option par ligne) *
                                </Form.Label>
                                <Form.Control
                                  as="textarea"
                                  rows={4}
                                  required={field.actif}
                                  value={field.options.join('\n')}
                                  onChange={(event) =>
                                    updateField(
                                      field.uid,
                                      'options',
                                      event.target.value.split('\n'),
                                    )
                                  }
                                  placeholder={'Première année\nDeuxième année\nTroisième année'}
                                />
                                <Form.Text>
                                  {field.options.filter((option) => option.trim()).length}
                                  {' '}option(s) valide(s).
                                </Form.Text>
                              </Form.Group>
                            </div>
                          )}

                          {field.type_champ !== 'STRUCTURE' && (
                            <div className="col-md-4">
                              <Form.Group controlId={`field-default-${field.uid}`}>
                                <Form.Label>Valeur par défaut</Form.Label>
                                <Form.Control
                                  maxLength={500}
                                  value={field.valeur_defaut}
                                  onChange={(event) =>
                                    updateField(
                                      field.uid,
                                      'valeur_defaut',
                                      event.target.value,
                                    )
                                  }
                                />
                              </Form.Group>
                            </div>
                          )}

                          <div className="col-md-4">
                            <Form.Group controlId={`field-minimum-length-${field.uid}`}>
                              <Form.Label>Longueur minimale</Form.Label>
                              <Form.Control
                                min={0}
                                type="number"
                                value={field.longueur_minimale ?? ''}
                                onChange={(event) =>
                                  updateField(
                                    field.uid,
                                    'longueur_minimale',
                                    event.target.value ? Number(event.target.value) : null,
                                  )
                                }
                              />
                            </Form.Group>
                          </div>

                          <div className="col-md-4">
                            <Form.Group controlId={`field-maximum-length-${field.uid}`}>
                              <Form.Label>Longueur maximale</Form.Label>
                              <Form.Control
                                min={1}
                                type="number"
                                value={field.longueur_maximale ?? ''}
                                onChange={(event) =>
                                  updateField(
                                    field.uid,
                                    'longueur_maximale',
                                    event.target.value ? Number(event.target.value) : null,
                                  )
                                }
                              />
                            </Form.Group>
                          </div>

                          <div className="col-md-4">
                            <Form.Group controlId={`field-order-${field.uid}`}>
                              <Form.Label>Ordre d'affichage</Form.Label>
                              <Form.Control
                                min={0}
                                type="number"
                                value={field.ordre_affichage}
                                onChange={(event) =>
                                  updateField(
                                    field.uid,
                                    'ordre_affichage',
                                    Number(event.target.value),
                                  )
                                }
                              />
                            </Form.Group>
                          </div>

                          <div className="col-12">
                            <div className="ct-field-options">
                              <Form.Check
                                checked={field.obligatoire}
                                id={`field-required-${field.uid}`}
                                label="Champ obligatoire"
                                onChange={(event) =>
                                  updateField(
                                    field.uid,
                                    'obligatoire',
                                    event.target.checked,
                                  )
                                }
                              />
                              <Form.Check
                                checked={field.visible_export}
                                id={`field-export-${field.uid}`}
                                label="Inclure dans les exports"
                                onChange={(event) =>
                                  updateField(
                                    field.uid,
                                    'visible_export',
                                    event.target.checked,
                                  )
                                }
                              />
                              <Form.Check
                                checked={field.afficher_sur_carte}
                                id={`field-card-${field.uid}`}
                                label="Afficher sur la carte"
                                onChange={(event) =>
                                  updateField(
                                    field.uid,
                                    'afficher_sur_carte',
                                    event.target.checked,
                                  )
                                }
                              />
                              <Form.Check
                                checked={field.actif}
                                id={`field-active-${field.uid}`}
                                label="Champ actif"
                                onChange={(event) =>
                                  updateField(
                                    field.uid,
                                    'actif',
                                    event.target.checked,
                                  )
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Collapse>
                </div>
              )
            })}
          </section>
        </Modal.Body>

        <Modal.Footer className="ct-modal-footer">
          <div className="ct-footer-hint">
            {remainingFieldsCount > 0 ? (
              <>
                <i className="bi bi-exclamation-circle me-2" aria-hidden="true" />
                {remainingFieldsCount} champ(s) à terminer
              </>
            ) : (
              <>
                <i className="bi bi-check-circle me-2" aria-hidden="true" />
                Configuration prête à enregistrer
              </>
            )}
          </div>

          <Button
            type="button"
            disabled={saving}
            onClick={onHide}
            variant="outline-secondary"
          >
            Annuler
          </Button>

          <Button disabled={saving} type="submit" variant="primary">
            {saving ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Enregistrement...
              </>
            ) : (
              <>
                <i className="bi bi-save me-2" aria-hidden="true" />
                Enregistrer
              </>
            )}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* Page principale                                                            */
/* -------------------------------------------------------------------------- */

export function TypesCartesPage() {
  const [items, setItems] = useState<CardType[]>([])
  const [models, setModels] = useState<StructureModel[]>([])
  const [configurations, setConfigurations] = useState<
    StructureConfiguration[]
  >([])

  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [activeOnly, setActiveOnly] = useState(false)

  const [loading, setLoading] = useState(true)
  const [referencesLoading, setReferencesLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [referencesError, setReferencesError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [item, setItem] = useState<CardType | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let mounted = true

    async function loadReferences() {
      setReferencesLoading(true)
      setReferencesError(null)

      try {
        const [loadedModels, loadedConfigurations] = await Promise.all([
          fetchAllPages<StructureModel>('/modeles-structures/'),
          fetchAllPages<StructureConfiguration>('/configurations-structures/'),
        ])

        if (!mounted) return

        setModels(loadedModels.filter((model) => model.actif))
        setConfigurations(loadedConfigurations)
      } catch (loadError) {
        if (mounted) setReferencesError(apiErrorMessage(loadError))
      } finally {
        if (mounted) setReferencesLoading(false)
      }
    }

    loadReferences()

    return () => {
      mounted = false
    }
  }, [refresh])

  useEffect(() => {
    let mounted = true

    async function loadCardTypes() {
      setLoading(true)
      setError(null)

      const params = new URLSearchParams({ page: String(page) })

      if (search) params.set('recherche', search)
      if (activeOnly) params.set('actifs', 'true')

      try {
        const response = await apiRequest<PageResult<CardType>>(
          `/types-cartes/?${params.toString()}`,
        )

        if (!response || !Array.isArray(response.results)) {
          throw new Error('Le serveur a renvoyé une réponse invalide.')
        }

        if (mounted) {
          setItems(response.results)
          setTotal(response.count)
        }
      } catch (loadError) {
        if (mounted) setError(apiErrorMessage(loadError))
      } finally {
        if (mounted) setLoading(false)
      }
    }

    loadCardTypes()

    return () => {
      mounted = false
    }
  }, [page, search, activeOnly, refresh])

  function openCreateModal() {
    setItem(null)
    setModalOpen(true)
    setSuccess(null)
  }

  function openEditModal(cardType: CardType) {
    setItem(cardType)
    setModalOpen(true)
    setSuccess(null)
  }

  function saved() {
    setModalOpen(false)
    setItem(null)
    setPage(1)
    setSuccess('Le type de carte et sa configuration ont été enregistrés.')
    setRefresh((current) => current + 1)
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextSearch = searchInput.trim()

    if (nextSearch !== search || page !== 1) {
      setPage(1)
      setSearch(nextSearch)
    }
  }

  function clearSearch() {
    setSearchInput('')
    setSearch('')
    setPage(1)
  }

  function getConfiguration(cardTypeId: number) {
    return (
      configurations.find(
        (configuration) => configuration.type_carte === cardTypeId,
      ) ?? null
    )
  }

  return (
    <div className="page-content ct-page">
      <PageHeading
        action={
          <Button
            disabled={referencesLoading}
            onClick={openCreateModal}
            variant="primary"
          >
            <i className="bi bi-plus-lg me-2" aria-hidden="true" />
            Nouveau type
          </Button>
        }
        description="Configurez les catégories de cartes, leurs règles, leurs structures et leurs champs spécifiques."
        title="Types de cartes"
      />

      {success && (
        <Alert
          dismissible
          onClose={() => setSuccess(null)}
          variant="success"
        >
          <i className="bi bi-check-circle me-2" aria-hidden="true" />
          {success}
        </Alert>
      )}

      {referencesError && (
        <Alert variant="warning">
          <strong>Chargement des modèles de structure impossible.</strong>
          <div className="mt-1">{referencesError}</div>
          <div className="mt-2 small">
            Les types de cartes restent consultables, mais la configuration
            des structures est temporairement indisponible.
          </div>
        </Alert>
      )}

      {error && (
        <Alert variant="danger">
          <i className="bi bi-exclamation-triangle me-2" aria-hidden="true" />
          {error}
        </Alert>
      )}

      <div className="ct-toolbar">
        <Form className="ct-search" onSubmit={submitSearch} role="search">
          <i className="bi bi-search" aria-hidden="true" />
          <Form.Control
            aria-label="Rechercher un type de carte"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Rechercher par nom, code ou description..."
          />
          <Button type="submit" variant="primary">
            Rechercher
          </Button>
          {(search || searchInput) && (
            <Button
              aria-label="Effacer la recherche"
              onClick={clearSearch}
              type="button"
              variant="outline-secondary"
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </Button>
          )}
        </Form>

        <div className="ct-toolbar-side">
          <span className="ct-count">
            <strong>{total}</strong> type{total > 1 ? 's' : ''} de cartes
          </span>
          <Form.Check
            checked={activeOnly}
            id="only-active-card-types"
            label="Actifs uniquement"
            onChange={(event) => {
              setPage(1)
              setActiveOnly(event.target.checked)
            }}
            type="switch"
          />
        </div>
      </div>

      <div className="ct-table-card">
        <Table className="ct-table" hover responsive>
          <thead>
            <tr>
              <th>Type de carte</th>
              <th>Code</th>
              <th>Champs</th>
              <th>Structure</th>
              <th>Validité</th>
              <th>Exigences</th>
              <th>Statut</th>
              <th aria-label="Actions" />
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="ct-state" colSpan={8}>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Chargement des types de cartes...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td className="ct-state" colSpan={8}>
                  <i
                    className="bi bi-credit-card-2-front"
                    aria-hidden="true"
                  />
                  <strong>Aucun résultat</strong>
                  <span>
                    Aucun type de carte ne correspond aux critères sélectionnés.
                  </span>
                </td>
              </tr>
            ) : (
              items.map((cardType) => {
                const configuration = getConfiguration(cardType.id)
                const model = configuration
                  ? models.find(
                      (entry) => entry.id === configuration.modele_origine,
                    )
                  : null

                const requirements: { icon: string; label: string }[] = []

                if (cardType.photographie_obligatoire) {
                  requirements.push({ icon: 'bi-camera', label: 'Photo' })
                }

                if (cardType.documents_obligatoires) {
                  requirements.push({
                    icon: 'bi-file-earmark-text',
                    label: 'Justificatifs',
                  })
                }

                return (
                  <tr key={cardType.id}>
                    <td>
                      <div className="ct-name">{cardType.nom}</div>
                      <div className="mt-2">
                        <Badge bg="primary-subtle" text="primary-emphasis">
                          {CATEGORY_LABELS[cardType.categorie] ??
                            cardType.categorie}
                        </Badge>
                      </div>
                      {cardType.description && (
                        <div className="ct-desc">
                          {cardType.description.slice(0, 100)}
                          {cardType.description.length > 100 ? '…' : ''}
                        </div>
                      )}
                    </td>

                    <td>
                      <span className="ct-code">{cardType.code}</span>
                    </td>

                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {cardType.champs.length}
                      </Badge>
                    </td>

                    <td>
                      {configuration?.actif && model ? (
                        <>
                          <div className="fw-semibold">{model.nom}</div>
                          <small className="text-secondary">
                            {configuration.niveaux_personnalises.length} niveau
                            {configuration.niveaux_personnalises.length > 1
                              ? 'x'
                              : ''}
                          </small>
                        </>
                      ) : (
                        <span className="text-secondary">Aucune structure</span>
                      )}
                    </td>

                    <td>
                      {cardType.duree_validite_jours
                        ? `${cardType.duree_validite_jours} jours`
                        : 'Non limitée'}
                    </td>

                    <td>
                      {requirements.length === 0 ? (
                        <span className="text-secondary">Aucune</span>
                      ) : (
                        <div className="ct-requirements">
                          {requirements.map((requirement) => (
                            <Badge
                              bg="light"
                              className="border"
                              key={requirement.label}
                              text="dark"
                            >
                              <i
                                className={`bi ${requirement.icon} me-1`}
                                aria-hidden="true"
                              />
                              {requirement.label}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>

                    <td>
                      <Badge
                        bg={
                          cardType.actif
                            ? 'success-subtle'
                            : 'secondary-subtle'
                        }
                        className="status-pill"
                        text={
                          cardType.actif
                            ? 'success-emphasis'
                            : 'secondary-emphasis'
                        }
                      >
                        <span className="ct-status-dot" />
                        {cardType.actif ? 'Actif' : 'Inactif'}
                      </Badge>
                    </td>

                    <td className="text-end">
                      <Button
                        type="button"
                        aria-label={`Modifier ${cardType.nom}`}
                        onClick={() => openEditModal(cardType)}
                        size="sm"
                        variant="outline-secondary"
                      >
                        <i className="bi bi-pencil" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </Table>

        <div className="ct-pagination">
          <PaginationControls
            onChange={setPage}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
          />
        </div>
      </div>

      {modalOpen && (
        <TypeCarteModal
          configuration={item ? getConfiguration(item.id) : null}
          item={item}
          models={models}
          onHide={() => setModalOpen(false)}
          onSaved={saved}
        />
      )}
    </div>
  )
}
