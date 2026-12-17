import { useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Card, Form, Spinner } from 'react-bootstrap'
import { apiRequest } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { apiErrorMessage, fetchAll } from '../cycle/api'
import type { Campaign, CampaignCardType } from '../cycle/types'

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
  }, [cardTypeId, campaignId])

  const childrenByParent = useMemo(() => {
    const result = new Map<number | null, CentralNode[]>()
    nodes.forEach((node) => {
      const siblings = result.get(node.structure_parente) ?? []
      siblings.push(node)
      result.set(node.structure_parente, siblings)
    })
    return result
  }, [nodes])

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
        </div>
        {isExpanded && children.map((child) => renderNode(child, level + 1))}
      </div>
    )
  }

  const roots = childrenByParent.get(null) ?? nodes.filter((node) => !node.structure_parente)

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
      ) : nodes.length === 0 ? (
        <Alert variant="info">Aucune structure ou aucun recensement ne correspond aux filtres.</Alert>
      ) : (
        <Card>
          <Card.Body>
            {roots.map((node) => renderNode(node))}
            {!roots.length && nodes.map((node) => renderNode(node))}
          </Card.Body>
        </Card>
      )}
    </div>
  )
}
