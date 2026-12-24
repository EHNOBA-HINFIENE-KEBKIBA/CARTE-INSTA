
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap'

import { apiRequest } from '../../shared/api/client'
import { apiErrorMessage, fetchAll } from './api'
import {
  createStructureCode,
  getAllowedParentStructureTypes,
  getChildStructureType,
  type StructureLevel,
  type StructureType,
} from './structureUtils'

/* =========================================================
   TYPES
========================================================= */

type Structure = {
  id: number
  nom: string
  code: string
  type_structure: StructureType
  structure_parente: number | null
  type_carte: number | null
  modele_origine: number | null
  active: boolean
  cree_le: string
}

type StructureModel = {
  id: number
  nom: string
  code: string
  categorie:
    | 'ETUDIANTE'
    | 'CHAMBRE_DELEGUES'
    | 'ADMINISTRATIVE'
    | 'CLUB_ASSOCIATION'
    | 'SIMPLE'
  description: string
  niveaux: StructureLevel[]
  actif: boolean
  cree_le: string
}

type CardType = {
  id: number
  nom: string
  code: string
  description: string
  categorie: string
  configuration_version: number
  photographie_obligatoire: boolean
  documents_obligatoires: boolean
  duree_validite_jours: number | null
  actif: boolean
}

type StructureForm = {
  nom: string
  code: string
  type_structure: StructureType
  structure_parente: string
  active: boolean
}

type TreeNode = Structure & {
  children: TreeNode[]
}

/* =========================================================
   CONSTANTES
========================================================= */

const structureTypeLabels: Record<StructureType, string> = {
  ETABLISSEMENT: 'Établissement',
  FACULTE: 'Faculté',
  DEPARTEMENT: 'Département',
  FILIERE: 'Filière',
  NIVEAU: 'Niveau',
  SERVICE: 'Service',
  DIRECTION: 'Direction',
  ORGANISATION: 'Organisation',
  CLUB: 'Club',
  ASSOCIATION: 'Association',
  COMMISSION: 'Commission',
}

const emptyForm: StructureForm = {
  nom: '',
  code: '',
  type_structure: 'DEPARTEMENT',
  structure_parente: '',
  active: true,
}

const emptyStructureLevels: StructureLevel[] = []

/* =========================================================
   OUTILS
========================================================= */

function buildTree(structures: Structure[]): TreeNode[] {
  const nodes = new Map<number, TreeNode>()

  structures.forEach((structure) => {
    nodes.set(structure.id, {
      ...structure,
      children: [],
    })
  })

  const roots: TreeNode[] = []

  nodes.forEach((node) => {
    const parent = node.structure_parente
      ? nodes.get(node.structure_parente)
      : undefined

    if (parent) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  })

  const sortNodes = (items: TreeNode[]) => {
    items.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
    items.forEach((item) => sortNodes(item.children))
  }

  sortNodes(roots)

  return roots
}

function getErrorMessage(error: unknown): string {
  return apiErrorMessage(error)
}

/* =========================================================
   COMPOSANT ARBORESCENCE RÉCURSIF
========================================================= */

type TreeNodeProps = {
  node: TreeNode
  level: number
  onAdd: (parent: Structure) => void
  onEdit: (structure: Structure) => void
  onToggle: (structure: Structure) => void
}

function StructureTreeNode({
  node,
  level,
  onAdd,
  onEdit,
  onToggle,
}: TreeNodeProps) {
  const [expanded, setExpanded] = useState(true)

  return (
    <div className="mb-2">
      <div
        className="d-flex align-items-center justify-content-between gap-2 p-3 rounded border"
        style={{
          marginLeft: `${level * 24}px`,
          backgroundColor: node.active ? '#fff' : '#f8f9fa',
        }}
      >
        <div className="d-flex align-items-center gap-2 flex-wrap">
            {node.children.length > 0 ? (
              <Button
                aria-expanded={expanded}
                aria-label={`${expanded ? 'Réduire' : 'Développer'} ${node.nom}`}
                className="p-0 border-0 text-secondary"
                onClick={() => setExpanded((current) => !current)}
                variant="link"
              >
                <i
                  aria-hidden="true"
                  className={`bi bi-caret-${expanded ? 'down' : 'right'}-fill`}
                />
              </Button>
            ) : (
              <span aria-hidden="true" className="text-secondary">•</span>
            )}

          <div>
            <div className="fw-semibold">
              {node.nom}
              {!node.active && (
                <Badge bg="secondary" className="ms-2">
                  Inactive
                </Badge>
              )}
            </div>

            <small className="text-muted">
              {structureTypeLabels[node.type_structure]} · {
                node.type_structure === 'NIVEAU'
                  ? createStructureCode(node.nom)
                  : node.code
              }
            </small>
          </div>

          <Badge bg="light" text="dark">
            {node.children.length}{' '}
            {node.children.length > 1 ? 'enfants' : 'enfant'}
          </Badge>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline-primary"
            onClick={() => onAdd(node)}
            title="Ajouter un élément enfant"
          >
            + Ajouter
          </Button>

          <Button
            size="sm"
            variant="outline-secondary"
            onClick={() => onEdit(node)}
          >
            Modifier
          </Button>

          <Button
            size="sm"
            variant={node.active ? 'outline-danger' : 'outline-success'}
            onClick={() => onToggle(node)}
          >
            {node.active ? 'Désactiver' : 'Activer'}
          </Button>
        </div>
      </div>

      {expanded && node.children.length > 0 && (
        <div className="mt-2">
          {node.children.map((child) => (
            <StructureTreeNode
              key={child.id}
              node={child}
              level={level + 1}
              onAdd={onAdd}
              onEdit={onEdit}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/* =========================================================
   PAGE PRINCIPALE
========================================================= */

export function StructuresPage() {
  const [structures, setStructures] = useState<Structure[]>([])
  const [cardTypes, setCardTypes] = useState<CardType[]>([])
  const [models, setModels] = useState<StructureModel[]>([])

  const [selectedCardType, setSelectedCardType] = useState('')
  const [selectedModel, setSelectedModel] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [showModal, setShowModal] = useState(false)
  const [editingStructure, setEditingStructure] =
    useState<Structure | null>(null)

  const [form, setForm] = useState<StructureForm>(emptyForm)
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false)

  /* -------------------------------------------------------
     CHARGEMENT DES DONNÉES
  ------------------------------------------------------- */

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [structuresData, cardTypesData, modelsData] =
        await Promise.all([
          fetchAll<Structure>('/structures/'),
          fetchAll<CardType>('/types-cartes/'),
          fetchAll<StructureModel>('/modeles-structures/'),
        ])

      setStructures(structuresData)
      setCardTypes(cardTypesData)
      setModels(modelsData.filter((model) => model.actif))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  /* -------------------------------------------------------
     FILTRAGE
  ------------------------------------------------------- */

  const cardTypeId = selectedCardType
    ? Number(selectedCardType)
    : null

  const modelId = selectedModel ? Number(selectedModel) : null

  const currentModel = useMemo(
    () => models.find((model) => model.id === modelId) ?? null,
    [models, modelId],
  )

  const cardStructures = useMemo(() => {
    if (!cardTypeId) return []

    return structures.filter(
      (structure) => structure.type_carte === cardTypeId,
    )
  }, [structures, cardTypeId])

  const tree = useMemo(
    () => buildTree(cardStructures),
    [cardStructures],
  )

  const activeCount = cardStructures.filter(
    (structure) => structure.active,
  ).length

  const inactiveCount = cardStructures.length - activeCount

  const availableLevels = currentModel?.niveaux ?? emptyStructureLevels

  const availableStructureTypes = useMemo(() => {
    if (availableLevels.length === 0) {
      return Object.keys(structureTypeLabels) as StructureType[]
    }

    return availableLevels.map((level) => level.type_structure)
  }, [availableLevels])

  const formParent = structures.find(
    (structure) => structure.id === Number(form.structure_parente),
  )
  const expectedFormType = formParent
    ? getChildStructureType(formParent.type_structure, availableLevels)
    : editingStructure?.type_structure ?? availableLevels[0]?.type_structure
  const formStructureTypes = expectedFormType
    ? availableStructureTypes.includes(expectedFormType)
      ? [expectedFormType]
      : []
    : availableLevels.length > 0
      ? []
      : availableStructureTypes

  const parentOptions = useMemo(() => {
    const descendants = new Set<number>()

    function collectDescendants(parentId: number) {
      cardStructures
        .filter((item) => item.structure_parente === parentId)
        .forEach((child) => {
          if (descendants.has(child.id)) return

          descendants.add(child.id)
          collectDescendants(child.id)
        })
    }

    if (editingStructure) collectDescendants(editingStructure.id)
    const allowedParentTypes = getAllowedParentStructureTypes(
      form.type_structure,
      availableLevels,
    )

    return cardStructures.filter(
      (item) =>
        item.id !== editingStructure?.id &&
        !descendants.has(item.id) &&
        (!allowedParentTypes || allowedParentTypes.includes(item.type_structure)),
    )
  }, [availableLevels, cardStructures, editingStructure, form.type_structure])

  /* -------------------------------------------------------
     OUVERTURE DU FORMULAIRE
  ------------------------------------------------------- */

  function openCreateModal(parent?: Structure) {
    setEditingStructure(null)
    setCodeManuallyEdited(false)
    setError('')
    setSuccess('')

    const childType = parent
      ? getChildStructureType(parent.type_structure, availableLevels)
      : undefined
    setForm({
      ...emptyForm,
      structure_parente: parent ? String(parent.id) : '',
      type_structure:
        (childType && availableStructureTypes.includes(childType)
          ? childType
          : availableStructureTypes[0]) ?? 'DEPARTEMENT',
    })

    setShowModal(true)
  }

  function openEditModal(structure: Structure) {
    setEditingStructure(structure)
    setCodeManuallyEdited(true)
    setError('')

    setForm({
      nom: structure.nom,
      code: structure.type_structure === 'NIVEAU'
        ? createStructureCode(structure.nom)
        : structure.code,
      type_structure: structure.type_structure,
      structure_parente: structure.structure_parente
        ? String(structure.structure_parente)
        : '',
      active: structure.active,
    })

    setShowModal(true)
  }

  function closeModal() {
    if (saving) return
    setShowModal(false)
    setEditingStructure(null)
    setCodeManuallyEdited(false)
    setForm(emptyForm)
  }

  /* -------------------------------------------------------
     ENREGISTREMENT
  ------------------------------------------------------- */

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedCardType) {
      setError('Sélectionnez d’abord un type de carte.')
      return
    }

    if (!form.nom.trim()) {
      setError('Le nom de la structure est obligatoire.')
      return
    }

    if (!form.code.trim()) {
      setError('Le code de la structure est obligatoire.')
      return
    }

    const parentId = form.structure_parente
      ? Number(form.structure_parente)
      : null

    if (editingStructure && parentId === editingStructure.id) {
      setError('Une structure ne peut pas être son propre parent.')
      return
    }

    const payload = {
      nom: form.nom.trim(),
      code: form.code.trim().toUpperCase(),
      type_structure: form.type_structure,
      structure_parente: parentId,
      type_carte: cardTypeId,
      modele_origine: modelId,
      active: form.active,
    }

    setSaving(true)
    setError('')

    try {
      if (editingStructure) {
        await apiRequest(
          `/structures/${editingStructure.id}/`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          },
        )

        setSuccess('Structure modifiée avec succès.')
      } else {
        await apiRequest('/structures/', {
          method: 'POST',
          body: JSON.stringify(payload),
        })

        setSuccess('Structure créée avec succès.')
      }

      setShowModal(false)
      setEditingStructure(null)
      setCodeManuallyEdited(false)
      setForm(emptyForm)

      await loadData()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  /* -------------------------------------------------------
     ACTIVATION / DÉSACTIVATION
  ------------------------------------------------------- */

  async function toggleActive(structure: Structure) {
    const action = structure.active ? 'désactiver' : 'activer'

    if (
      !window.confirm(
        `Voulez-vous vraiment ${action} « ${structure.nom} » ?`,
      )
    ) {
      return
    }

    setError('')
    setSuccess('')

    try {
      await apiRequest(`/structures/${structure.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          active: !structure.active,
        }),
      })

      setSuccess(
        structure.active
          ? 'Structure désactivée.'
          : 'Structure activée.',
      )

      await loadData()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  /* -------------------------------------------------------
     GÉNÉRATION AUTOMATIQUE DU CODE
  ------------------------------------------------------- */

  function handleNameChange(value: string) {
    setForm((previous) => ({
      ...previous,
      nom: value,
      code: editingStructure || codeManuallyEdited
        ? previous.code
        : createStructureCode(value),
    }))
  }

  /* -------------------------------------------------------
     AFFICHAGE
  ------------------------------------------------------- */

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center py-5">
        <Spinner animation="border" />
        <span className="ms-3">Chargement des structures...</span>
      </div>
    )
  }

  return (
    <div className="container-fluid py-3">
      {/* EN-TÊTE */}

      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Structures</h2>
          <p className="text-muted mb-0">
            Organisez les structures hiérarchiques associées à chaque
            type de carte.
          </p>
        </div>

        <Button
          variant="outline-secondary"
          onClick={() => void loadData()}
        >
          Actualiser
        </Button>
      </div>

      {/* MESSAGES */}

      {error && (
        <Alert
          variant="danger"
          dismissible
          onClose={() => setError('')}
        >
          {error}
        </Alert>
      )}

      {success && (
        <Alert
          variant="success"
          dismissible
          onClose={() => setSuccess('')}
        >
          {success}
        </Alert>
      )}

      {/* SÉLECTION DU TYPE DE CARTE */}

      <Card className="mb-4 shadow-sm">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col md={6}>
              <Form.Group>
                <Form.Label className="fw-semibold">
                  Type de carte
                </Form.Label>

                <Form.Select
                  value={selectedCardType}
                  onChange={(event) => {
                    setSelectedCardType(event.target.value)
                    setSelectedModel('')
                    setSuccess('')
                    setError('')
                  }}
                >
                  <option value="">
                    Sélectionner un type de carte
                  </option>

                  {cardTypes.map((cardType) => (
                    <option
                      key={cardType.id}
                      value={cardType.id}
                    >
                      {cardType.nom}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>

            <Col md={6}>
              <Form.Group>
                <Form.Label className="fw-semibold">
                  Modèle de structure
                </Form.Label>

                <Form.Select
                  value={selectedModel}
                  disabled={!selectedCardType}
                  onChange={(event) =>
                    setSelectedModel(event.target.value)
                  }
                >
                  <option value="">
                    Structure personnalisée / aucun modèle
                  </option>

                  {models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.nom}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>

          {currentModel && (
            <Alert variant="info" className="mt-3 mb-0">
              <div className="fw-semibold">{currentModel.nom}</div>
              <div>{currentModel.description}</div>

              {currentModel.niveaux.length > 0 && (
                <div className="mt-2">
                  <strong>Niveaux prévus :</strong>{' '}
                  {currentModel.niveaux
                    .map((level) => level.label)
                    .join(' → ')}
                </div>
              )}

              <small className="d-block mt-2">
                Ce modèle sert de référence pour la création des
                structures. Les niveaux affichés ne sont pas créés
                automatiquement dans la base de données.
              </small>
            </Alert>
          )}
        </Card.Body>
      </Card>

      {/* CONTENU APRÈS SÉLECTION */}

      {!selectedCardType ? (
        <Card className="text-center py-5">
          <Card.Body>
            <h5>Sélectionnez un type de carte</h5>
            <p className="text-muted mb-0">
              L’arborescence correspondante apparaîtra ici.
            </p>
          </Card.Body>
        </Card>
      ) : (
        <>
          {/* STATISTIQUES */}

          <Row className="g-3 mb-4">
            <Col sm={4}>
              <Card className="shadow-sm h-100">
                <Card.Body>
                  <div className="text-muted small">
                    Total des structures
                  </div>
                  <div className="fs-3 fw-bold">
                    {cardStructures.length}
                  </div>
                </Card.Body>
              </Card>
            </Col>

            <Col sm={4}>
              <Card className="shadow-sm h-100">
                <Card.Body>
                  <div className="text-muted small">
                    Structures actives
                  </div>
                  <div className="fs-3 fw-bold text-success">
                    {activeCount}
                  </div>
                </Card.Body>
              </Card>
            </Col>

            <Col sm={4}>
              <Card className="shadow-sm h-100">
                <Card.Body>
                  <div className="text-muted small">
                    Structures inactives
                  </div>
                  <div className="fs-3 fw-bold text-secondary">
                    {inactiveCount}
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* ARBORESCENCE */}

          <Card className="shadow-sm">
            <Card.Header className="d-flex justify-content-between align-items-center flex-wrap gap-2 bg-white py-3">
              <div>
                <h5 className="mb-0">Arborescence des structures</h5>
                <small className="text-muted">
                  {cardTypes.find(
                    (item) => item.id === cardTypeId,
                  )?.nom}
                </small>
              </div>

              <Button
                variant="primary"
                onClick={() => openCreateModal()}
              >
                + Ajouter une structure principale
              </Button>
            </Card.Header>

            <Card.Body>
              {tree.length === 0 ? (
                <div className="text-center py-5">
                  <h6>Aucune structure enregistrée</h6>
                  <p className="text-muted">
                    Commencez par ajouter une structure principale.
                  </p>

                  <Button
                    variant="primary"
                    onClick={() => openCreateModal()}
                  >
                    Créer la première structure
                  </Button>
                </div>
              ) : (
                <div className="overflow-auto">
                  {tree.map((node) => (
                    <StructureTreeNode
                      key={node.id}
                      node={node}
                      level={0}
                      onAdd={openCreateModal}
                      onEdit={openEditModal}
                      onToggle={(structure) =>
                        void toggleActive(structure)
                      }
                    />
                  ))}
                </div>
              )}
            </Card.Body>
          </Card>
        </>
      )}

      {/* MODALE AJOUT / MODIFICATION */}

      <Modal
        show={showModal}
        onHide={closeModal}
        centered
        backdrop="static"
      >
        <Form onSubmit={handleSubmit}>
          <Modal.Header closeButton={!saving}>
            <Modal.Title>
              {editingStructure
                ? 'Modifier une structure'
                : 'Nouvelle structure'}
            </Modal.Title>
          </Modal.Header>

          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Label>Nom de la structure *</Form.Label>
              <Form.Control
                value={form.nom}
                onChange={(event) =>
                  handleNameChange(event.target.value)
                }
                placeholder="Ex. Département Informatique"
                required
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Code *</Form.Label>
              <Form.Control
                value={form.code}
                onChange={(event) => {
                  setCodeManuallyEdited(true)
                  setForm((previous) => ({
                    ...previous,
                    code: event.target.value.toUpperCase(),
                  }))
                }}
                placeholder="Ex. DEPT_INFO"
                required
              />
              <Form.Text className="text-muted">
                Le code est généré à partir du nom et peut être réutilisé.
              </Form.Text>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Type de structure *</Form.Label>

              <Form.Select
                disabled={formStructureTypes.length <= 1}
                value={formStructureTypes.includes(form.type_structure) ? form.type_structure : ''}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    type_structure: event.target.value as StructureType,
                  }))
                }
                required
              >
                {formStructureTypes.length === 0 && (
                  <option value="">Aucun niveau suivant disponible</option>
                )}
                {formStructureTypes.map((type) => (
                  <option key={type} value={type}>
                    {structureTypeLabels[type]}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Structure parente</Form.Label>

              <Form.Select
                value={form.structure_parente}
                onChange={(event) => {
                  const parentId = event.target.value
                  const nextParent = structures.find(
                    (structure) => structure.id === Number(parentId),
                  )
                  const nextType = nextParent
                    ? getChildStructureType(nextParent.type_structure, availableLevels)
                    : !editingStructure
                      ? availableLevels[0]?.type_structure
                      : undefined
                  setForm((previous) => ({
                    ...previous,
                    structure_parente: parentId,
                    type_structure: nextType && availableStructureTypes.includes(nextType)
                      ? nextType
                      : previous.type_structure,
                  }))
                }}
              >
                <option value="">Aucune (structure principale)</option>

                {parentOptions
                  .filter(
                    (structure) =>
                      structure.id !== editingStructure?.id,
                  )
                  .map((structure) => (
                    <option
                      key={structure.id}
                      value={structure.id}
                    >
                      {structure.nom}
                    </option>
                  ))}
              </Form.Select>
            </Form.Group>

            <Form.Check
              type="switch"
              id="structure-active"
              label="Structure active"
              checked={form.active}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  active: event.target.checked,
                }))
              }
            />
          </Modal.Body>

          <Modal.Footer>
            <Button
              variant="secondary"
              onClick={closeModal}
              disabled={saving}
            >
              Annuler
            </Button>

            <Button
              variant="primary"
              type="submit"
              disabled={saving || !formStructureTypes.includes(form.type_structure)}
            >
              {saving ? (
                <>
                  <Spinner size="sm" className="me-2" />
                  Enregistrement...
                </>
              ) : editingStructure ? (
                'Enregistrer les modifications'
              ) : (
                'Créer la structure'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  )
}
