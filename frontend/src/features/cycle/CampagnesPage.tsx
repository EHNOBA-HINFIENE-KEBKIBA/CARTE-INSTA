
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert,
  Badge,
  Button,
  Form,
  Modal,
  Nav,
  Spinner,
  Table,
} from 'react-bootstrap'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { apiRequest } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { PaginationControls } from '../../shared/components/PaginationControls'
import { apiErrorMessage, fetchAll, requireData } from './api'
import {
  campaignStatusLabels,
  type Campaign,
  type CampaignCardType,
  type CampaignStatus,
  type PageResult,
  type SyncOperation,
} from './types'

const pageSize = 25

const campaignStatuses = Object.keys(
  campaignStatusLabels,
) as CampaignStatus[]

const administratorRoles = ['SUPER_ADMIN', 'ADMIN']

const synchronizationManagerRoles = [
  'SUPER_ADMIN',
  'ADMIN',
  'CONTROLEUR',
]

type AgentOption = {
  id: number
  email: string
  first_name: string
  last_name: string
}

type StructureOption = {
  id: number
  nom: string
  code: string
  type_structure:
    | 'ETABLISSEMENT'
    | 'FACULTE'
    | 'DEPARTEMENT'
    | 'FILIERE'
    | 'NIVEAU'
    | 'SERVICE'
    | 'DIRECTION'
    | 'ORGANISATION'
    | 'CLUB'
    | 'ASSOCIATION'
    | 'COMMISSION'
  structure_parente: number | null
  type_carte: number | null
  modele_origine: number | null
  active: boolean
  cree_le: string
}

type CampaignStructureElement = {
  id: number
  campagne: number
  structure: number
}

type CampaignAssignment = Campaign['affectations'][number]

type StructureNode = StructureOption & {
  children: StructureNode[]
}

function getCampaignStatusVariant(status: CampaignStatus) {
  switch (status) {
    case 'ACTIVE':
      return 'success' as const
    case 'CLOTUREE':
    case 'ANNULEE':
      return 'danger' as const
    case 'PLANIFIEE':
      return 'info' as const
    default:
      return 'light' as const
  }
}

function getSyncStatusVariant(
  status: SyncOperation['statut']
) {
  switch (status) {
    case 'TRAITEE':
      return 'success'

    case 'RECUE':
      return 'info'

    case 'CONFLIT':
      return 'warning'

    case 'ECHEC':
      return 'danger'

    default:
      return 'secondary'
  }
}

/* -------------------------------------------------------------------------- */
/*                         CONSTRUCTION DE L'ARBRE                            */
/* -------------------------------------------------------------------------- */

function buildStructureTree(
  structures: StructureOption[],
): StructureNode[] {
  const structureMap = new Map<number, StructureNode>()

  structures.forEach((structure) => {
    structureMap.set(structure.id, {
      ...structure,
      children: [],
    })
  })

  const roots: StructureNode[] = []

  structureMap.forEach((node) => {
    const parent = node.structure_parente
      ? structureMap.get(node.structure_parente)
      : undefined

    if (parent && parent.id !== node.id) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  })

  function sortNodes(nodes: StructureNode[]) {
    nodes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
    nodes.forEach((node) => sortNodes(node.children))
  }

  sortNodes(roots)

  return roots
}

function getDescendantIds(node: StructureNode): number[] {
  return [
    node.id,
    ...node.children.flatMap((child) => getDescendantIds(child)),
  ]
}

function getStructureTypeLabel(type: StructureOption['type_structure']) {
  const labels: Record<StructureOption['type_structure'], string> = {
    ETABLISSEMENT: 'Établissement',
    FACULTE: 'Faculté / école',
    DEPARTEMENT: 'Département',
    FILIERE: 'Filière',
    NIVEAU: "Niveau d'étude",
    SERVICE: 'Service',
    DIRECTION: 'Direction',
    ORGANISATION: 'Organisation',
    CLUB: 'Club',
    ASSOCIATION: 'Association',
    COMMISSION: 'Commission',
  }

  return labels[type]
}

/* -------------------------------------------------------------------------- */
/*                          NOEUD DE L'ARBRE                                  */
/* -------------------------------------------------------------------------- */

function StructureTreeNode({
  node,
  selectedIds,
  authorizedIds,
  onToggle,
  depth = 0,
}: {
  node: StructureNode
  selectedIds: number[]
  authorizedIds: number[]
  onToggle: (node: StructureNode) => void
  depth?: number
}) {
  const [expanded, setExpanded] = useState(depth < 2)

  const descendantIds = getDescendantIds(node)

  const selectedCount = descendantIds.filter((id) =>
    selectedIds.includes(id),
  ).length

  const allSelected = selectedCount === descendantIds.length

  const someSelected =
    selectedCount > 0 && !allSelected

  const alreadyAuthorized = authorizedIds.includes(node.id)

  return (
    <div className="structure-tree-node">
      <div
        className="d-flex align-items-center gap-2 py-2"
        style={{ paddingLeft: `${depth * 22}px` }}
      >
        {node.children.length > 0 ? (
          <Button
            aria-label={
              expanded
                ? `Réduire ${node.nom}`
                : `Développer ${node.nom}`
            }
            className="p-0"
            onClick={() => setExpanded((value) => !value)}
            size="sm"
            variant="link"
          >
            <i
              aria-hidden="true"
              className={`bi ${
                expanded ? 'bi-chevron-down' : 'bi-chevron-right'
              }`}
            />
          </Button>
        ) : (
          <span style={{ width: 24 }} />
        )}

        <Form.Check
          checked={allSelected}
          id={`structure-select-${node.id}`}
          label={
            <span>
              <span className="fw-medium">{node.nom}</span>
              <span className="text-secondary small ms-2">
                {getStructureTypeLabel(node.type_structure)}
                {' · '}
                {node.code}
              </span>
            </span>
          }
          onChange={() => onToggle(node)}
        />

        {someSelected && (
          <Badge bg="info">Sélection partielle</Badge>
        )}

        {alreadyAuthorized && (
          <Badge bg="success">Autorisée</Badge>
        )}

        {node.children.length > 0 && (
          <span className="text-secondary small ms-auto">
            {node.children.length} enfant(s)
          </span>
        )}
      </div>

      {expanded && node.children.length > 0 && (
        <div>
          {node.children.map((child) => (
            <StructureTreeNode
              authorizedIds={authorizedIds}
              depth={depth + 1}
              key={child.id}
              node={child}
              onToggle={onToggle}
              selectedIds={selectedIds}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                              FORMULAIRE CAMPAGNE                           */
/* -------------------------------------------------------------------------- */

function CampaignModal({
  item,
  cardTypes,
  onHide,
  onSaved,
}: {
  item: Campaign | null
  cardTypes: CampaignCardType[]
  onHide: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    nom: item?.nom ?? '',
    description: item?.description ?? '',
    instructions: item?.instructions ?? '',
    type_carte: item ? String(item.type_carte) : '',
    date_debut: item?.date_debut ?? '',
    date_fin: item?.date_fin ?? '',
    annee_academique: item?.annee_academique ?? '',
    statut: item?.statut ?? ('BROUILLON' as CampaignStatus),
    collecte_publique_active:
      item?.collecte_publique_active ?? false,
  })

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!form.type_carte) {
      setError('Sélectionnez un type de carte.')
      return
    }

    if (
      !form.date_debut ||
      !form.date_fin ||
      form.date_fin < form.date_debut
    ) {
      setError('La date de fin doit être postérieure à la date de début.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const payload = {
        ...form,
        type_carte: Number(form.type_carte),
      }

      requireData(
        await apiRequest<Campaign>(
          item ? `/campagnes/${item.id}/` : '/campagnes/',
          {
            method: item ? 'PATCH' : 'POST',
            body: JSON.stringify(payload),
          },
        ),
      )

      onSaved()
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onHide={onHide} show size="lg">
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title>
            {item ? 'Modifier la campagne' : 'Nouvelle campagne'}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}

          <Form.Group className="mb-3" controlId="campaign-name">
            <Form.Label>Nom de la campagne *</Form.Label>
            <Form.Control
              autoFocus
              maxLength={150}
              onChange={(event) =>
                setForm({ ...form, nom: event.target.value })
              }
              required
              value={form.nom}
            />
          </Form.Group>

          <Form.Group className="mb-3" controlId="campaign-description">
            <Form.Label>Description</Form.Label>
            <Form.Control
              as="textarea"
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
              rows={3}
              value={form.description}
            />
          </Form.Group>

          <Form.Group className="mb-3" controlId="campaign-instructions">
            <Form.Label>Instructions pour les étudiants</Form.Label>
            <Form.Control
              as="textarea"
              onChange={(event) =>
                setForm({ ...form, instructions: event.target.value })
              }
              rows={3}
              value={form.instructions}
            />
            <Form.Text>
              Ces instructions seront affichées aux étudiants lors de leur
              demande publique.
            </Form.Text>
          </Form.Group>

          <Form.Group className="mb-3" controlId="campaign-card-type">
            <Form.Label>Type de carte *</Form.Label>
            <Form.Select
              disabled={Boolean(item)}
              onChange={(event) =>
                setForm({ ...form, type_carte: event.target.value })
              }
              required
              value={form.type_carte}
            >
              <option value="">Sélectionner un type</option>

              {cardTypes
                .filter((cardType) => cardType.actif)
                .map((cardType) => (
                  <option key={cardType.id} value={cardType.id}>
                    {cardType.nom} ({cardType.code})
                  </option>
                ))}
            </Form.Select>

            {item && (
              <Form.Text>
                Le type de carte est verrouillé après la création de la
                campagne afin de préserver la cohérence des formulaires et
                des données déjà collectées.
              </Form.Text>
            )}
          </Form.Group>

          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="campaign-academic-year">
                <Form.Label>Année académique</Form.Label>
                <Form.Control
                  maxLength={20}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      annee_academique: event.target.value,
                    })
                  }
                  placeholder="2026-2027"
                  value={form.annee_academique}
                />
              </Form.Group>
            </div>

            <div className="col-md-6">
              <Form.Group controlId="campaign-start">
                <Form.Label>Date de début *</Form.Label>
                <Form.Control
                  onChange={(event) =>
                    setForm({
                      ...form,
                      date_debut: event.target.value,
                      date_fin:
                        form.date_fin &&
                        form.date_fin < event.target.value
                          ? ''
                          : form.date_fin,
                    })
                  }
                  required
                  type="date"
                  value={form.date_debut}
                />
              </Form.Group>
            </div>

            <div className="col-md-6">
              <Form.Group controlId="campaign-end">
                <Form.Label>Date de fin *</Form.Label>
                <Form.Control
                  min={form.date_debut || undefined}
                  onChange={(event) =>
                    setForm({ ...form, date_fin: event.target.value })
                  }
                  required
                  type="date"
                  value={form.date_fin}
                />
              </Form.Group>
            </div>

            {item && (
              <div className="col-md-6">
                <Form.Group controlId="campaign-status">
                  <Form.Label>Statut</Form.Label>
                  <Form.Select
                    onChange={(event) =>
                      setForm({
                        ...form,
                        statut: event.target.value as CampaignStatus,
                      })
                    }
                    value={form.statut}
                  >
                    {campaignStatuses.map((status) => (
                      <option key={status} value={status}>
                        {campaignStatusLabels[status]}
                      </option>
                    ))}
                  </Form.Select>
                  <Form.Text>
                    Pour modifier les champs d’un formulaire déjà publié, clôturez la campagne, modifiez le type de carte, puis réactivez-la : la nouvelle version sera publiée.
                  </Form.Text>
                </Form.Group>
              </div>
            )}

            <div className="col-12">
              <Form.Check
                checked={form.collecte_publique_active}
                id="campaign-public-enabled"
                label="Autoriser le formulaire public pour les étudiants"
                onChange={(event) =>
                  setForm({
                    ...form,
                    collecte_publique_active: event.target.checked,
                  })
                }
              />

              <Form.Text>
                Le formulaire public ne sera accessible que si la campagne
                est active et que la période de collecte est respectée.
              </Form.Text>
            </div>
          </div>
        </Modal.Body>

        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">
            Annuler
          </Button>

          <Button disabled={saving} type="submit">
            {saving ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Enregistrement…
              </>
            ) : (
              'Enregistrer'
            )}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/*                         AFFECTATIONS ET STRUCTURES                         */
/* -------------------------------------------------------------------------- */

function AssignmentsModal({
  campaign,
  onHide,
  onChanged,
}: {
  campaign: Campaign
  onHide: () => void
  onChanged: () => void
}) {
  const [agents, setAgents] = useState<AgentOption[]>([])
  const [structures, setStructures] = useState<StructureOption[]>([])
  const [structureElements, setStructureElements] = useState<
    CampaignStructureElement[]
  >([])

  const [assignments, setAssignments] = useState<CampaignAssignment[]>(
    campaign.affectations,
  )

  const [selectedStructureIds, setSelectedStructureIds] = useState<
    number[]
  >([])

  const [agentId, setAgentId] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadData() {
      setLoading(true)
      setError(null)

      try {
        const [agentResults, structureResults, elementResults] =
          await Promise.all([
            fetchAll<AgentOption>('/users/?role=AGENT'),
            fetchAll<StructureOption>('/structures/'),
            fetchAll<CampaignStructureElement>(
              `/elements-campagne-autorises/?campagne=${campaign.id}`,
            ),
          ])

        if (!active) return

        setAgents(agentResults)
        setStructures(structureResults)
        setStructureElements(elementResults)
      } catch (loadError) {
        if (active) {
          setError(apiErrorMessage(loadError))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadData()

    return () => {
      active = false
    }
  }, [campaign.id])

  const assignedAgentIds = useMemo(
    () => assignments.map((assignment) => assignment.agent),
    [assignments],
  )

  const compatibleStructures = useMemo(
    () =>
      structures.filter(
        (structure) =>
          structure.active &&
          (structure.type_carte === campaign.type_carte ||
            structure.type_carte === null),
      ),
    [structures, campaign.type_carte],
  )

  const structureTree = useMemo(
    () => buildStructureTree(compatibleStructures),
    [compatibleStructures],
  )

  const authorizedIds = useMemo(
    () => structureElements.map((element) => element.structure),
    [structureElements],
  )

  const structuresToAdd = selectedStructureIds.filter(
    (id) => !authorizedIds.includes(id),
  )

  function toggleStructure(node: StructureNode) {
    const ids = getDescendantIds(node)

    setSelectedStructureIds((current) => {
      const allSelected = ids.every((id) => current.includes(id))

      if (allSelected) {
        return current.filter((id) => !ids.includes(id))
      }

      return [...new Set([...current, ...ids])]
    })
  }

  async function addAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const agent = Number(agentId)

    if (!Number.isInteger(agent) || agent < 1) {
      setError('Sélectionnez un agent de collecte.')
      return
    }

    if (assignedAgentIds.includes(agent)) {
      setError('Cet agent est déjà affecté à cette campagne.')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess(null)

    try {
      const created = requireData(
        await apiRequest<CampaignAssignment>(
          '/affectations-campagnes/',
          {
            method: 'POST',
            body: JSON.stringify({
              campagne: campaign.id,
              agent,
            }),
          },
        ),
      )

      setAssignments((current) => [...current, created])
      setAgentId('')
      setSuccess('Agent affecté à la campagne.')
      onChanged()
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  async function removeAssignment(id: number) {
    setSaving(true)
    setError(null)
    setSuccess(null)

    try {
      await apiRequest(`/affectations-campagnes/${id}/`, {
        method: 'DELETE',
      })

      setAssignments((current) =>
        current.filter((assignment) => assignment.id !== id),
      )

      setSuccess('Affectation supprimée.')
      onChanged()
    } catch (deleteError) {
      setError(apiErrorMessage(deleteError))
    } finally {
      setSaving(false)
    }
  }

  async function addStructures() {
    if (structuresToAdd.length === 0) {
      setError('Sélectionnez au moins une nouvelle structure.')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess(null)

    const createdElements: CampaignStructureElement[] = []
    const errors: string[] = []

    try {
      for (const structure of structuresToAdd) {
        try {
          const created = requireData(
            await apiRequest<CampaignStructureElement>(
              '/elements-campagne-autorises/',
              {
                method: 'POST',
                body: JSON.stringify({
                  campagne: campaign.id,
                  structure,
                }),
              },
            ),
          )

          createdElements.push(created)
        } catch (saveError) {
          errors.push(
            `Structure #${structure} : ${apiErrorMessage(saveError)}`,
          )
        }
      }

      if (createdElements.length > 0) {
        setStructureElements((current) => [
          ...current,
          ...createdElements,
        ])
      }

      setSelectedStructureIds([])

      if (errors.length > 0) {
        setError(
          `${createdElements.length} structure(s) ajoutée(s). ${errors.join(' | ')}`,
        )
      } else {
        setSuccess(
          `${createdElements.length} structure(s) autorisée(s) pour cette campagne.`,
        )
      }

      if (createdElements.length > 0) {
        onChanged()
      }
    } finally {
      setSaving(false)
    }
  }

  async function removeStructure(id: number) {
    setSaving(true)
    setError(null)
    setSuccess(null)

    try {
      await apiRequest(`/elements-campagne-autorises/${id}/`, {
        method: 'DELETE',
      })

      setStructureElements((current) =>
        current.filter((element) => element.id !== id),
      )

      setSuccess('Structure retirée du périmètre de la campagne.')
      onChanged()
    } catch (deleteError) {
      setError(apiErrorMessage(deleteError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onHide={onHide} show size="xl">
      <Modal.Header closeButton>
        <Modal.Title>
          Affectations · {campaign.nom}
        </Modal.Title>
      </Modal.Header>

      <Modal.Body>
        {error && (
          <Alert
            dismissible
            onClose={() => setError(null)}
            variant="danger"
          >
            {error}
          </Alert>
        )}

        {success && (
          <Alert
            dismissible
            onClose={() => setSuccess(null)}
            variant="success"
          >
            {success}
          </Alert>
        )}

        {loading ? (
          <div className="text-center py-4">
            <Spinner animation="border" size="sm" />
            <span className="ms-2">Chargement des affectations…</span>
          </div>
        ) : (
          <>
            <h2 className="h6 mb-2">1. Agents de collecte</h2>

            <p className="text-secondary small">
              Affectez les agents qui pourront participer à cette campagne.
              Leur périmètre de collecte doit également être contrôlé par
              l'API.
            </p>

            <Form
              className="d-flex flex-column flex-md-row gap-2 mb-3"
              onSubmit={addAssignment}
            >
              <Form.Select
                aria-label="Agent de collecte"
                disabled={saving || agents.length === 0}
                onChange={(event) => setAgentId(event.target.value)}
                required
                value={agentId}
              >
                <option value="">Sélectionner un agent</option>

                {agents
                  .filter(
                    (agent) => !assignedAgentIds.includes(agent.id),
                  )
                  .map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {[
                        agent.first_name,
                        agent.last_name,
                      ]
                        .filter(Boolean)
                        .join(' ') || agent.email}
                      {' · '}
                      {agent.email}
                    </option>
                  ))}
              </Form.Select>

              <Button
                disabled={saving || !agentId}
                type="submit"
              >
                Affecter
              </Button>
            </Form>

            <div className="d-grid gap-2">
              {assignments.map((assignment) => (
                <div
                  className="d-flex align-items-center justify-content-between rounded border p-2"
                  key={assignment.id}
                >
                  <span className="small">
                    {[
                      assignment.agent_nom,
                      assignment.agent_email,
                    ]
                      .filter(Boolean)
                      .join(' · ') ||
                      `Compte agent #${assignment.agent}`}
                  </span>

                  <Button
                    aria-label={`Retirer le compte agent ${assignment.agent}`}
                    disabled={saving}
                    onClick={() =>
                      void removeAssignment(assignment.id)
                    }
                    size="sm"
                    variant="outline-danger"
                  >
                    Retirer
                  </Button>
                </div>
              ))}

              {assignments.length === 0 && (
                <div className="empty-inline-state">
                  Aucun agent affecté.
                </div>
              )}
            </div>

            <hr />

            <h2 className="h6 mb-2">
              2. Structures autorisées
            </h2>

            <p className="text-secondary small">
              Sélectionnez les structures concernées par la campagne.
              Cocher une structure parente sélectionne également ses
              descendants.
            </p>

            {structureTree.length === 0 ? (
              <Alert variant="warning">
                Aucune structure active compatible avec ce type de carte.
              </Alert>
            ) : (
              <div className="border rounded p-3 mb-3">
                {structureTree.map((node) => (
                  <StructureTreeNode
                    authorizedIds={authorizedIds}
                    key={node.id}
                    node={node}
                    onToggle={toggleStructure}
                    selectedIds={selectedStructureIds}
                  />
                ))}
              </div>
            )}

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
              <div className="small text-secondary">
                {selectedStructureIds.length} structure(s) sélectionnée(s)
                {' · '}
                {structuresToAdd.length} nouvelle(s) autorisation(s)
              </div>

              <Button
                disabled={saving || structuresToAdd.length === 0}
                onClick={() => void addStructures()}
              >
                {saving ? (
                  <>
                    <Spinner
                      animation="border"
                      size="sm"
                      className="me-2"
                    />
                    Enregistrement…
                  </>
                ) : (
                  'Autoriser les structures sélectionnées'
                )}
              </Button>
            </div>

            <hr />

            <h2 className="h6 mb-2">
              3. Structures déjà autorisées
            </h2>

            <div className="d-grid gap-2">
              {structureElements.length === 0 ? (
                <div className="empty-inline-state">
                  Aucune structure autorisée pour le moment.
                </div>
              ) : (
                structureElements.map((element) => {
                  const structure = structures.find(
                    (item) => item.id === element.structure,
                  )

                  return (
                    <div
                      className="d-flex align-items-center justify-content-between rounded border p-2"
                      key={element.id}
                    >
                      <span className="small">
                        {structure
                          ? `${structure.nom} (${structure.code})`
                          : `Structure #${element.structure}`}
                      </span>

                      <Button
                        aria-label={`Retirer la structure ${element.structure}`}
                        disabled={saving}
                        onClick={() =>
                          void removeStructure(element.id)
                        }
                        size="sm"
                        variant="outline-danger"
                      >
                        Retirer
                      </Button>
                    </div>
                  )
                })
              )}
            </div>
          </>
        )}
      </Modal.Body>

      <Modal.Footer>
        <Button onClick={onHide} variant="outline-secondary">
          Fermer
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/*                              LISTE DES CAMPAGNES                           */
/* -------------------------------------------------------------------------- */

function CampaignsPanel() {
  const { user } = useAuth()

  const canManage = Boolean(
    user && administratorRoles.includes(user.role),
  )

  const [items, setItems] = useState<Campaign[]>([])
  const [cardTypes, setCardTypes] = useState<CampaignCardType[]>([])
  const [total, setTotal] = useState(0)

  const [page, setPage] = useState(1)
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [editing, setEditing] = useState<Campaign | null>(null)
  const [assigning, setAssigning] = useState<Campaign | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true

    async function loadData() {
      setLoading(true)

      const params = new URLSearchParams({
        page: String(page),
      })

      if (query) params.set('recherche', query)
      if (statusFilter) params.set('statut', statusFilter)

      try {
        const [response, types] = await Promise.all([
          apiRequest<PageResult<Campaign>>(
            `/campagnes/?${params.toString()}`,
          ),
          fetchAll<CampaignCardType>('/types-cartes/'),
        ])

        const pageData = requireData(response)

        if (!active) return

        setItems(pageData.results)
        setTotal(pageData.count)
        setCardTypes(types)
        setError(null)
      } catch (loadError) {
        if (active) {
          setError(apiErrorMessage(loadError))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadData()

    return () => {
      active = false
    }
  }, [page, query, statusFilter, refresh])

  function saved() {
    setModalOpen(false)
    setEditing(null)
    setLoading(true)
    setSuccess('Campagne enregistrée.')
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

  async function copyPublicLink(item: Campaign) {
    if (!item.jeton_public) {
      setError('Cette campagne ne possède pas de jeton public.')
      return
    }

    const url = `${window.location.origin}/campagne/${item.jeton_public}`

    try {
      await navigator.clipboard.writeText(url)
      setSuccess('Lien public copié.')
      setError(null)
    } catch {
      setError(`Copiez ce lien manuellement : ${url}`)
    }
  }

  return (
    <section>
      <div className="reference-toolbar">
        <Form
          className="reference-search"
          onSubmit={submitSearch}
          role="search"
        >
          <i aria-hidden="true" className="bi bi-search" />

          <Form.Control
            aria-label="Rechercher une campagne"
            onChange={(event) =>
              setQueryInput(event.target.value)
            }
            placeholder="Nom ou référence…"
            value={queryInput}
          />

          <Button type="submit" variant="outline-primary">
            Rechercher
          </Button>
        </Form>

        <div className="d-flex align-items-center gap-3">
          <span className="small text-secondary">
            {total} campagne(s)
          </span>

          {canManage && (
            <Button
              onClick={() => {
                setEditing(null)
                setModalOpen(true)
              }}
            >
              <i
                aria-hidden="true"
                className="bi bi-plus-lg me-2"
              />
              Nouvelle campagne
            </Button>
          )}
        </div>
      </div>

      <div className="mb-3" style={{ maxWidth: 250 }}>
        <Form.Select
          aria-label="Filtrer par statut de campagne"
          onChange={(event) => {
            setLoading(true)
            setPage(1)
            setStatusFilter(event.target.value)
          }}
          value={statusFilter}
        >
          <option value="">Tous les statuts</option>

          {campaignStatuses.map((status) => (
            <option key={status} value={status}>
              {campaignStatusLabels[status]}
            </option>
          ))}
        </Form.Select>
      </div>

      {success && (
        <Alert
          dismissible
          onClose={() => setSuccess(null)}
          variant="success"
        >
          {success}
        </Alert>
      )}

      {error && (
        <Alert
          dismissible
          onClose={() => setError(null)}
          variant="danger"
        >
          {error}
        </Alert>
      )}

      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Campagne</th>
              <th>Type de carte</th>
              <th>Période</th>
              <th>Statut</th>
              <th>Agents</th>
              <th aria-label="Actions" />
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  <Spinner animation="border" size="sm" />
                  <span className="ms-2">Chargement…</span>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  Aucune campagne trouvée.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="table-primary-text">
                      {item.nom}
                    </div>
                    <div className="table-secondary-text">
                      {item.reference}
                    </div>
                  </td>

                  <td>
                    {cardTypes.find(
                      (type) => type.id === item.type_carte,
                    )?.nom ?? `Type #${item.type_carte}`}
                  </td>

                  <td>
                    {item.date_debut} – {item.date_fin}
                  </td>

                  <td>
                    <Badge
                      bg={getCampaignStatusVariant(item.statut)}
                      text={
                        item.statut === 'ACTIVE'
                          ? undefined
                          : 'dark'
                      }
                    >
                      {campaignStatusLabels[item.statut]}
                    </Badge>
                  </td>

                  <td>{item.affectations.length}</td>

                  <td className="text-end">
                    <div className="d-flex justify-content-end gap-2">
                      {item.collecte_publique_active && (
                        <Button
                          aria-label={`Copier le lien public de ${item.nom}`}
                          disabled={item.statut !== 'ACTIVE'}
                          onClick={() =>
                            void copyPublicLink(item)
                          }
                          size="sm"
                          variant="outline-success"
                        >
                          <i
                            aria-hidden="true"
                            className="bi bi-link-45deg"
                          />
                        </Button>
                      )}

                      {canManage && (
                        <>
                          <Button
                            aria-label={`Affecter des agents à ${item.nom}`}
                            onClick={() => setAssigning(item)}
                            size="sm"
                            variant="outline-primary"
                          >
                            <i
                              aria-hidden="true"
                              className="bi bi-person-plus"
                            />
                          </Button>

                          <Button
                            aria-label={`Modifier ${item.nom}`}
                            onClick={() => {
                              setEditing(item)
                              setModalOpen(true)
                            }}
                            size="sm"
                            variant="outline-secondary"
                          >
                            <i
                              aria-hidden="true"
                              className="bi bi-pencil"
                            />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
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

      {modalOpen && (
        <CampaignModal
          cardTypes={cardTypes}
          item={editing}
          onHide={() => {
            setModalOpen(false)
            setEditing(null)
          }}
          onSaved={saved}
        />
      )}

      {assigning && (
        <AssignmentsModal
          campaign={assigning}
          onChanged={() => {
            setRefresh((current) => current + 1)
          }}
          onHide={() => setAssigning(null)}
        />
      )}
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/*                       SUIVI DES SYNCHRONISATIONS ANDROID                   */
/* -------------------------------------------------------------------------- */

function SynchronisationsPanel() {
  const { user } = useAuth()

  const canProcess = Boolean(
    user && synchronizationManagerRoles.includes(user.role),
  )

  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [operations, setOperations] = useState<SyncOperation[]>([])

  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  const [campaignFilter, setCampaignFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true

    async function loadData() {
      setLoading(true)

      const params = new URLSearchParams({
        page: String(page),
      })

      if (campaignFilter) {
        params.set('campagne', campaignFilter)
      }

      if (statusFilter) {
        params.set('statut', statusFilter)
      }

      try {
        const [response, campaignItems] = await Promise.all([
          apiRequest<PageResult<SyncOperation>>(
            `/synchronisations/?${params.toString()}`,
          ),
          fetchAll<Campaign>('/campagnes/'),
        ])

        const pageData = requireData(response)

        if (!active) return

        setOperations(pageData.results)
        setTotal(pageData.count)
        setCampaigns(campaignItems)
        setError(null)
      } catch (loadError) {
        if (active) {
          setError(apiErrorMessage(loadError))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadData()

    return () => {
      active = false
    }
  }, [page, campaignFilter, statusFilter, refresh])

  async function processOperation(id: number) {
    if (!canProcess) return

    setProcessingId(id)
    setError(null)
    setSuccess(null)

    try {
      await apiRequest(`/synchronisations/${id}/traiter/`, {
        method: 'POST',
      })

      setSuccess('Traitement de l’opération demandé au serveur.')
      setRefresh((current) => current + 1)
    } catch (processError) {
      setError(apiErrorMessage(processError))
      setRefresh((current) => current + 1)
    } finally {
      setProcessingId(null)
    }
  }

  function refreshOperations() {
    setLoading(true)
    setRefresh((current) => current + 1)
  }

  const treatedCount = operations.filter(
    (operation) => operation.statut === 'TRAITEE',
  ).length

  const errorCount = operations.filter(
    (operation) =>
      operation.statut === 'ECHEC' ||
      operation.statut === 'CONFLIT',
  ).length

  const pendingCount = operations.filter(
    (operation) =>
      operation.statut !== 'TRAITEE' &&
      operation.statut !== 'ECHEC' &&
      operation.statut !== 'CONFLIT',
  ).length

  return (
    <section>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h3 className="h6 mb-1">
            Suivi des transmissions Android
          </h3>
          <p className="text-secondary small mb-0">
            Consultez les opérations envoyées par les agents depuis
            l'application mobile.
          </p>
        </div>

        <Button
          onClick={refreshOperations}
          variant="outline-primary"
        >
          <i
            aria-hidden="true"
            className="bi bi-arrow-clockwise me-2"
          />
          Actualiser
        </Button>
      </div>

      {error && (
        <Alert
          dismissible
          onClose={() => setError(null)}
          variant="danger"
        >
          {error}
        </Alert>
      )}

      {success && (
        <Alert
          dismissible
          onClose={() => setSuccess(null)}
          variant="success"
        >
          {success}
        </Alert>
      )}

      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <div className="text-secondary small">
                Opérations sur cette page
              </div>
              <div className="h3 mb-0">{operations.length}</div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <div className="text-secondary small">
                Traitées sur cette page
              </div>
              <div className="h3 mb-0 text-success">
                {treatedCount}
              </div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <div className="text-secondary small">
                En attente sur cette page
              </div>
              <div className="h3 mb-0">{pendingCount}</div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <div className="text-secondary small">
                Échecs et conflits sur cette page
              </div>
              <div className="h3 mb-0 text-danger">
                {errorCount}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="d-flex flex-column flex-md-row gap-2 mb-3">
        <Form.Select
          aria-label="Filtrer par campagne"
          onChange={(event) => {
            setPage(1)
            setCampaignFilter(event.target.value)
          }}
          value={campaignFilter}
        >
          <option value="">Toutes les campagnes</option>

          {campaigns.map((campaign) => (
            <option key={campaign.id} value={campaign.id}>
              {campaign.reference} · {campaign.nom}
            </option>
          ))}
        </Form.Select>

        <Form.Select
          aria-label="Filtrer par statut de synchronisation"
          onChange={(event) => {
            setPage(1)
            setStatusFilter(event.target.value)
          }}
          value={statusFilter}
        >
          <option value="">Tous les statuts</option>
          <option value="EN_ATTENTE">En attente</option>
          <option value="EN_COURS">En cours</option>
          <option value="TRAITEE">Traitée</option>
          <option value="ECHEC">Échec</option>
          <option value="CONFLIT">Conflit</option>
        </Form.Select>
      </div>

      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Opération</th>
              <th>Campagne</th>
              <th>Statut</th>
              <th>Résultat / erreur</th>
              <th aria-label="Actions" />
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={5}>
                  <Spinner animation="border" size="sm" />
                  <span className="ms-2">Chargement…</span>
                </td>
              </tr>
            ) : operations.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={5}>
                  Aucune opération synchronisée.
                </td>
              </tr>
            ) : (
              operations.map((operation) => {
                const campaign = campaigns.find(
                  (item) => item.id === operation.campagne,
                )

                const resultIdentifier =
                  operation.resultat_serveur?.identifiant

                const resultReference =
                  operation.resultat_serveur?.reference

                const resultText =
                  operation.erreur ||
                  (typeof resultIdentifier === 'string'
                    ? resultIdentifier
                    : undefined) ||
                  (typeof resultReference === 'string'
                    ? resultReference
                    : undefined) ||
                  'Aucun détail disponible.'

                const canRetry =
                  canProcess &&
                  operation.statut !== 'TRAITEE' &&
                  processingId !== operation.id

                return (
                  <tr key={operation.id}>
                    <td>
                      <div className="table-primary-text">
                        {operation.type_operation}
                      </div>
                      <div className="table-secondary-text">
                        {operation.identifiant_operation}
                      </div>
                    </td>

                    <td>
                      {campaign
                        ? campaign.reference
                        : `Campagne #${operation.campagne}`}
                    </td>

                    <td>
                      <Badge
                        bg={getSyncStatusVariant(operation.statut)}
                      >
                        {operation.statut}
                      </Badge>
                    </td>

                    <td className="small">
                      {resultText}
                    </td>

                    <td className="text-end">
                      {canRetry && (
                        <Button
                          aria-label={`Traiter l’opération ${operation.id}`}
                          disabled={processingId !== null}
                          onClick={() =>
                            void processOperation(operation.id)
                          }
                          size="sm"
                          variant="outline-primary"
                        >
                          {processingId === operation.id ? (
                            <Spinner
                              animation="border"
                              size="sm"
                            />
                          ) : (
                            'Traiter'
                          )}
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

      {!canProcess && (
        <p className="text-secondary small mt-3 mb-0">
          Vous pouvez consulter les opérations auxquelles votre rôle
          donne accès. Le traitement manuel est réservé aux profils
          autorisés.
        </p>
      )}
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/*                                  PAGE                                      */
/* -------------------------------------------------------------------------- */

export function CampagnesPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const activeTab =
    searchParams.get('onglet') === 'synchronisations'
      ? 'synchronisations'
      : 'campagnes'

  return (
    <div className="page-content">
      <PageHeading
        description="Planifiez les campagnes de collecte, affectez les agents et suivez les transmissions provenant du formulaire public et de l'application Android."
        title="Campagnes et collecte"
      />

      <Nav
        activeKey={activeTab}
        className="reference-tabs"
        onSelect={(key) =>
          setSearchParams(
            key === 'campagnes'
              ? {}
              : { onglet: key ?? 'campagnes' },
          )
        }
        variant="tabs"
      >
        <Nav.Item>
          <Nav.Link eventKey="campagnes">
            Campagnes
          </Nav.Link>
        </Nav.Item>

        <Nav.Item>
          <Nav.Link eventKey="synchronisations">
            Synchronisation
          </Nav.Link>
        </Nav.Item>
      </Nav>

      {activeTab === 'synchronisations' ? (
        <div className="reference-tab-content">
          <div className="reference-tab-heading">
            <h2>Opérations synchronisées</h2>
            <p>
              Suivez les transmissions effectuées par les agents
              depuis l'application Android.
            </p>
          </div>

          <SynchronisationsPanel />
        </div>
      ) : (
        <div className="reference-tab-content">
          <CampaignsPanel />
        </div>
      )}
    </div>
  )
}
