import { useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Card, Form, Modal, Spinner, Table } from 'react-bootstrap'
import { apiRequest, downloadApiFile } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { apiErrorMessage, fetchAll } from '../cycle/api'
import {
  requestStatusLabels,
  type Campaign,
  type CampaignCardType,
  type CardRequest,
  type CardRequestStatus,
} from '../cycle/types'

type CentralNode = {
  id: number
  nom: string
  code: string
  type_structure: string
  structure_parente: number | null
  nombre_personnes: number
  nombre_recensements: number
  nombre_valides: number
  nombre_attente: number
  nombre_a_corriger: number
}

export function VueCentraliseePage() {
  const [cardTypes, setCardTypes] = useState<CampaignCardType[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [nodes, setNodes] = useState<CentralNode[]>([])
  const [cardTypeId, setCardTypeId] = useState('')
  const [campaignId, setCampaignId] = useState('')
  const [status, setStatus] = useState<CardRequestStatus | ''>('')
  const [structureSearch, setStructureSearch] = useState('')
  const [selectedStructure, setSelectedStructure] = useState<CentralNode | null>(null)
  const [branchRequests, setBranchRequests] = useState<CardRequest[]>([])
  const [branchLoading, setBranchLoading] = useState(false)
  const [branchError, setBranchError] = useState<string | null>(null)
  const [exportingBranch, setExportingBranch] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<number>>(new Set())

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAll<CampaignCardType>('/types-cartes/'),
      fetchAll<Campaign>('/campagnes/'),
    ]).then(([types, campaignsData]) => {
      if (active) {
        setCardTypes(types)
        setCampaigns(campaignsData)
        setError(null)
      }
    }).catch((loadError: unknown) => {
      if (active) setError(apiErrorMessage(loadError))
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams()
    if (cardTypeId) params.set('type_carte', cardTypeId)
    if (campaignId) params.set('campagne', campaignId)
    if (status) params.set('statut', status)
    apiRequest<{ structures: CentralNode[] }>(
      `/rapports/vue-centralisee/${params.size ? `?${params}` : ''}`,
    ).then((response) => {
      if (!response) throw new Error('Le serveur n’a pas renvoyé la vue centralisée.')
      if (active) {
        setNodes(response.structures)
        setExpanded(new Set(response.structures.filter((node) => node.structure_parente === null).map((node) => node.id)))
        setError(null)
      }
    }).catch((loadError: unknown) => {
      if (active) setError(apiErrorMessage(loadError))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [cardTypeId, campaignId, status])

  useEffect(() => {
    if (!selectedStructure) return
    let active = true
    setBranchLoading(true)
    setBranchError(null)
    const params = new URLSearchParams({
      structure: String(selectedStructure.id),
    })
    if (cardTypeId) params.set('type_carte', cardTypeId)
    if (campaignId) params.set('campagne', campaignId)
    if (status) params.set('statut', status)
    fetchAll<CardRequest>(`/demandes-cartes/?${params}`)
      .then((items) => {
        if (active) setBranchRequests(items)
      })
      .catch((loadError: unknown) => {
        if (active) setBranchError(apiErrorMessage(loadError))
      })
      .finally(() => {
        if (active) setBranchLoading(false)
      })
    return () => { active = false }
  }, [selectedStructure, cardTypeId, campaignId, status])

  const visibleNodes = useMemo(() => {
    const normalized = structureSearch.trim().toLocaleLowerCase('fr')
    if (!normalized) return nodes
    const byId = new Map(nodes.map((node) => [node.id, node]))
    const included = new Set<number>()
    nodes.forEach((node) => {
      if (
        !node.nom.toLocaleLowerCase('fr').includes(normalized) &&
        !node.code.toLocaleLowerCase('fr').includes(normalized)
      ) return
      let current: CentralNode | undefined = node
      while (current && !included.has(current.id)) {
        included.add(current.id)
        current = current.structure_parente
          ? byId.get(current.structure_parente)
          : undefined
      }
    })
    return nodes.filter((node) => included.has(node.id))
  }, [nodes, structureSearch])

  const childrenByParent = useMemo(() => {
    const result = new Map<number | null, CentralNode[]>()
    visibleNodes.forEach((node) => {
      const siblings = result.get(node.structure_parente) ?? []
      siblings.push(node)
      result.set(node.structure_parente, siblings)
    })
    return result
  }, [visibleNodes])

  function toggle(id: number) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function renderNode(node: CentralNode, level = 0) {
    const children = childrenByParent.get(node.id) ?? []
    const isExpanded = expanded.has(node.id)
    return (
      <div key={node.id}>
        <div className="d-flex align-items-center gap-2 border-bottom py-2" style={{ paddingLeft: `${level * 24}px` }}>
          {children.length > 0 ? (
            <button
              aria-label={isExpanded ? `Réduire ${node.nom}` : `Développer ${node.nom}`}
              className="btn btn-link btn-sm text-secondary p-0"
              onClick={() => toggle(node.id)}
              type="button"
            >
              <i aria-hidden="true" className={`bi ${isExpanded ? 'bi-chevron-down' : 'bi-chevron-right'}`} />
            </button>
          ) : <span style={{ width: '20px' }} />}
          <div className="flex-grow-1">
            <strong>{node.nom}</strong>
            <div className="small text-secondary">{node.code}</div>
          </div>
          <Badge bg="primary-subtle" text="primary">{node.nombre_personnes} personne(s)</Badge>
          <Badge bg="success-subtle" text="success">{node.nombre_valides} validé(s)</Badge>
          <Badge bg="warning-subtle" text="warning">{node.nombre_attente} attente</Badge>
          <Button
            aria-label={`Afficher les dossiers de ${node.nom}`}
            onClick={() => setSelectedStructure(node)}
            size="sm"
            variant="outline-primary"
          >
            Dossiers
          </Button>
        </div>
        {isExpanded && children.map((child) => renderNode(child, level + 1))}
      </div>
    )
  }

  const roots = visibleNodes.filter((node) =>
    !visibleNodes.some((candidate) => candidate.id === node.structure_parente),
  )

  async function exportBranch() {
    if (!selectedStructure) return
    setExportingBranch(true)
    setBranchError(null)
    const params = new URLSearchParams({
      format: 'XLSX',
      structure: String(selectedStructure.id),
    })
    if (cardTypeId) params.set('type_carte', cardTypeId)
    if (campaignId) params.set('campagne', campaignId)
    try {
      await downloadApiFile(`/exports/attributions/?${params}`)
    } catch (exportError) {
      setBranchError(apiErrorMessage(exportError))
    } finally {
      setExportingBranch(false)
    }
  }

  return (
    <div className="page-content">
      <PageHeading
        description="Explorez les effectifs selon les structures configurées pour chaque type de carte."
        title="Vue centralisée"
      />
      {error && <Alert variant="danger">{error}</Alert>}
      <Card className="mb-3">
        <Card.Body>
          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="central-card-type">
                <Form.Label>Type de carte</Form.Label>
                <Form.Select value={cardTypeId} onChange={(event) => setCardTypeId(event.target.value)}>
                  <option value="">Tous les types</option>
                  {cardTypes.map((type) => <option key={type.id} value={type.id}>{type.nom}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="central-status">
                <Form.Label>État du recensement</Form.Label>
                <Form.Select value={status} onChange={(event) => setStatus(event.target.value as CardRequestStatus | '')}>
                  <option value="">Tous les états</option>
                  {Object.entries(requestStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="central-search">
                <Form.Label>Rechercher une structure</Form.Label>
                <Form.Control
                  onChange={(event) => setStructureSearch(event.target.value)}
                  placeholder="Nom ou code de structure…"
                  value={structureSearch}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="central-campaign">
                <Form.Label>Campagne</Form.Label>
                <Form.Select value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
                  <option value="">Toutes les campagnes</option>
                  {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.nom}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
          </div>
        </Card.Body>
      </Card>
      {loading ? (
        <div className="text-center p-5"><Spinner animation="border" /></div>
      ) : visibleNodes.length === 0 ? (
        <Alert variant="info">Aucune structure ou aucun recensement ne correspond aux filtres.</Alert>
      ) : (
        <Card>
          <Card.Body>
            {roots.map((node) => renderNode(node))}
          </Card.Body>
        </Card>
      )}
      <Modal onHide={() => setSelectedStructure(null)} show={Boolean(selectedStructure)} size="xl">
        <Modal.Header closeButton>
          <Modal.Title>Dossiers · {selectedStructure?.nom}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {branchError && <Alert variant="danger">{branchError}</Alert>}
          {branchLoading ? (
            <div className="text-center p-4"><Spinner animation="border" /></div>
          ) : (
            <Table responsive>
              <thead>
                <tr><th>Identité</th><th>Campagne</th><th>Source</th><th>Date</th><th>État</th></tr>
              </thead>
              <tbody>
                {branchRequests.length === 0 ? (
                  <tr><td className="text-secondary" colSpan={5}>Aucun dossier pour cette structure et ces filtres.</td></tr>
                ) : branchRequests.map((request) => (
                  <tr key={request.id}>
                    <td>
                      <div>{request.personne_resume
                        ? `${request.personne_resume.prenoms} ${request.personne_resume.nom}`
                        : `Personne #${request.personne}`}</div>
                      <small className="text-secondary">{request.personne_resume?.identifiant_interne ?? request.reference}</small>
                    </td>
                    <td>{campaigns.find((campaign) => campaign.id === request.campagne)?.nom ?? '—'}</td>
                    <td>{request.source_collecte}</td>
                    <td>{request.date_demande}</td>
                    <td>{requestStatusLabels[request.statut]}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Modal.Body>
        <Modal.Footer>
          <span className="me-auto small text-secondary">{branchRequests.length} dossier(s)</span>
          <Button disabled={exportingBranch || branchRequests.length === 0} onClick={() => void exportBranch()} variant="outline-primary">
            {exportingBranch ? <Spinner animation="border" size="sm" /> : 'Exporter les attributions de la branche'}
          </Button>
          <Button onClick={() => setSelectedStructure(null)} variant="secondary">Fermer</Button>
        </Modal.Footer>
      </Modal>
    </div>
  )
}
