import { useEffect, useState, type FormEvent } from 'react'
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
const campaignStatuses = Object.keys(campaignStatusLabels) as CampaignStatus[]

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
    type_carte: item ? String(item.type_carte) : '',
    date_debut: item?.date_debut ?? '',
    date_fin: item?.date_fin ?? '',
    statut: item?.statut ?? ('BROUILLON' as CampaignStatus),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(
        await apiRequest<Campaign>(
          item ? `/campagnes/${item.id}/` : '/campagnes/',
          {
            method: item ? 'PATCH' : 'POST',
            body: JSON.stringify({ ...form, type_carte: Number(form.type_carte) }),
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
    <Modal onHide={onHide} show>
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title>{item ? 'Modifier la campagne' : 'Nouvelle campagne'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="campaign-name">
            <Form.Label>Nom *</Form.Label>
            <Form.Control
              autoFocus
              maxLength={150}
              onChange={(event) => setForm({ ...form, nom: event.target.value })}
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
          <Form.Group className="mb-3" controlId="campaign-card-type">
            <Form.Label>Type de carte *</Form.Label>
            <Form.Select
              onChange={(event) => setForm({ ...form, type_carte: event.target.value })}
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
          </Form.Group>
          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="campaign-start">
                <Form.Label>Date de début *</Form.Label>
                <Form.Control
                  onChange={(event) =>
                    setForm({ ...form, date_debut: event.target.value })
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
                  onChange={(event) => setForm({ ...form, date_fin: event.target.value })}
                  required
                  type="date"
                  value={form.date_fin}
                />
              </Form.Group>
            </div>
            {item && (
              <div className="col-12">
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
                </Form.Group>
              </div>
            )}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">
            Annuler
          </Button>
          <Button disabled={saving} type="submit">
            {saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function AssignmentsModal({
  campaign,
  onHide,
  onChanged,
}: {
  campaign: Campaign
  onHide: () => void
  onChanged: () => void
}) {
  const [agentsText, setAgentsText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function addAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const agentIds = [...new Set(
      agentsText
        .split(/[\s,;]+/)
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value > 0),
    )]
    if (agentIds.length === 0) {
      setError('Saisissez au moins un identifiant numérique de compte agent.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      for (const agent of agentIds) {
        requireData(await apiRequest('/affectations-campagnes/', {
          method: 'POST',
          body: JSON.stringify({ campagne: campaign.id, agent }),
        }))
      }
      setAgentsText('')
      onChanged()
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  async function removeAssignment(id: number) {
    setError(null)
    try {
      await apiRequest(`/affectations-campagnes/${id}/`, { method: 'DELETE' })
      onChanged()
    } catch (deleteError) {
      setError(apiErrorMessage(deleteError))
    }
  }

  return (
    <Modal onHide={onHide} show>
      <Modal.Header closeButton>
        <Modal.Title>Affectations · {campaign.nom}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        <p className="text-secondary small">
          Saisissez les identifiants des comptes agents, séparés par des virgules ou espaces. Les affectations actuelles sont
          conservées avec la campagne.
        </p>
        <Form className="d-flex gap-2 mb-3" onSubmit={addAssignment}>
          <Form.Control
            aria-label="Identifiants des comptes agents"
            onChange={(event) => setAgentsText(event.target.value)}
            placeholder="ID du compte agent"
            required
            value={agentsText}
          />
          <Button disabled={saving} type="submit">
            Affecter
          </Button>
        </Form>
        <div className="d-grid gap-2">
          {campaign.affectations.length === 0 ? (
            <div className="empty-inline-state">Aucun agent affecté.</div>
          ) : (
            campaign.affectations.map((assignment) => (
              <div
                className="d-flex align-items-center justify-content-between rounded border p-2"
                key={assignment.id}
              >
                <span className="small">Compte agent #{assignment.agent}</span>
                <Button
                  aria-label={`Retirer le compte agent ${assignment.agent}`}
                  onClick={() => void removeAssignment(assignment.id)}
                  size="sm"
                  variant="outline-danger"
                >
                  Retirer
                </Button>
              </div>
            ))
          )}
        </div>
      </Modal.Body>
    </Modal>
  )
}

function CampaignsPanel() {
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
    const params = new URLSearchParams({ page: String(page) })
    if (query) params.set('recherche', query)
    if (statusFilter) params.set('statut', statusFilter)
    Promise.all([
      apiRequest<PageResult<Campaign>>(`/campagnes/?${params}`),
      fetchAll<CampaignCardType>('/types-cartes/'),
    ])
      .then(([response, types]) => {
        const pageData = requireData(response)
        if (active) {
          setItems(pageData.results)
          setTotal(pageData.count)
          setCardTypes(types)
          setError(null)
        }
      })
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

  return (
    <section>
      <div className="reference-toolbar">
        <Form className="reference-search" onSubmit={submitSearch} role="search">
          <i aria-hidden="true" className="bi bi-search" />
          <Form.Control
            aria-label="Rechercher une campagne"
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Nom ou référence…"
            value={queryInput}
          />
          <Button type="submit" variant="outline-primary">Rechercher</Button>
        </Form>
        <div className="d-flex align-items-center gap-3">
          <span className="small text-secondary">{total} campagne(s)</span>
          <Button
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
          >
            <i aria-hidden="true" className="bi bi-plus-lg me-2" />
            Nouvelle campagne
          </Button>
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
            <option key={status} value={status}>{campaignStatusLabels[status]}</option>
          ))}
        </Form.Select>
      </div>
      {success && <Alert dismissible onClose={() => setSuccess(null)} variant="success">{success}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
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
              <tr><td className="table-state" colSpan={6}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
            ) : items.length === 0 ? (
              <tr><td className="table-state" colSpan={6}>Aucune campagne trouvée.</td></tr>
            ) : items.map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="table-primary-text">{item.nom}</div>
                  <div className="table-secondary-text">{item.reference}</div>
                </td>
                <td>{cardTypes.find((type) => type.id === item.type_carte)?.nom ?? `Type #${item.type_carte}`}</td>
                <td>{item.date_debut} – {item.date_fin}</td>
                <td><Badge bg={item.statut === 'ACTIVE' ? 'success-subtle' : 'light'} text={item.statut === 'ACTIVE' ? 'success' : 'secondary'}>{campaignStatusLabels[item.statut]}</Badge></td>
                <td>{item.affectations.length}</td>
                <td className="text-end">
                  <div className="d-flex justify-content-end gap-2">
                    <Button aria-label={`Affecter des agents à ${item.nom}`} onClick={() => setAssigning(item)} size="sm" variant="outline-primary">
                      <i aria-hidden="true" className="bi bi-person-plus" />
                    </Button>
                    <Button aria-label={`Modifier ${item.nom}`} onClick={() => { setEditing(item); setModalOpen(true) }} size="sm" variant="outline-secondary">
                      <i aria-hidden="true" className="bi bi-pencil" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <PaginationControls onChange={(nextPage) => { setLoading(true); setPage(nextPage) }} page={page} pageSize={pageSize} total={total} />
      </div>
      {modalOpen && <CampaignModal cardTypes={cardTypes} item={editing} onHide={() => setModalOpen(false)} onSaved={saved} />}
      {assigning && (
        <AssignmentsModal
          campaign={assigning}
          onChanged={() => { setAssigning(null); setRefresh((current) => current + 1) }}
          onHide={() => setAssigning(null)}
        />
      )}
    </section>
  )
}

function SynchronisationsPanel() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [operations, setOperations] = useState<SyncOperation[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [form, setForm] = useState({
    campagne: '',
    type_operation: 'PERSONNE' as SyncOperation['type_operation'],
    donnees: '{\n  \n}',
  })

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest<PageResult<SyncOperation>>(`/synchronisations/?page=${page}`),
      fetchAll<Campaign>('/campagnes/'),
    ])
      .then(([response, campaignItems]) => {
        const pageData = requireData(response)
        if (active) {
          setOperations(pageData.results)
          setTotal(pageData.count)
          setCampaigns(campaignItems)
          setError(null)
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(apiErrorMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [page, refresh])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      let payload: Record<string, unknown>
      try {
        const parsed: unknown = JSON.parse(form.donnees)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          throw new Error('Les données doivent former un objet JSON.')
        }
        payload = parsed as Record<string, unknown>
      } catch (parseError) {
        throw new Error(
          parseError instanceof Error ? parseError.message : 'Le JSON est invalide.',
        )
      }
      requireData(await apiRequest('/synchronisations/', {
        method: 'POST',
        body: JSON.stringify({
          identifiant_operation: crypto.randomUUID(),
          campagne: Number(form.campagne),
          type_operation: form.type_operation,
          donnees: payload,
        }),
      }))
      setSuccess('Opération transmise au serveur.')
      setLoading(true)
      setPage(1)
      setRefresh((current) => current + 1)
    } catch (submitError) {
      setError(apiErrorMessage(submitError))
    } finally {
      setSaving(false)
    }
  }

  async function processOperation(id: number) {
    setError(null)
    setSuccess(null)
    try {
      await apiRequest(`/synchronisations/${id}/traiter/`, { method: 'POST' })
      setSuccess('Opération traitée.')
      setLoading(true)
      setRefresh((current) => current + 1)
    } catch (processError) {
      setError(apiErrorMessage(processError))
      setLoading(true)
      setRefresh((current) => current + 1)
    }
  }

  return (
    <section>
      <div className="row g-3 mb-4">
        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-body">
              <h2 className="h6 mb-3">Transmettre une opération</h2>
              {error && <Alert variant="danger">{error}</Alert>}
              {success && <Alert variant="success">{success}</Alert>}
              <Form onSubmit={submit}>
                <Form.Group className="mb-3" controlId="sync-campaign">
                  <Form.Label>Campagne *</Form.Label>
                  <Form.Select onChange={(event) => setForm({ ...form, campagne: event.target.value })} required value={form.campagne}>
                    <option value="">Sélectionner une campagne</option>
                    {campaigns.filter((campaign) => ['ACTIVE', 'PLANIFIEE'].includes(campaign.statut)).map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>{campaign.reference} · {campaign.nom}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
                <Form.Group className="mb-3" controlId="sync-type">
                  <Form.Label>Type d’opération</Form.Label>
                  <Form.Select onChange={(event) => setForm({ ...form, type_operation: event.target.value as SyncOperation['type_operation'] })} value={form.type_operation}>
                    <option value="PERSONNE">Nouvelle personne</option>
                    <option value="DEMANDE">Demande de carte</option>
                  </Form.Select>
                </Form.Group>
                <Form.Group className="mb-3" controlId="sync-data">
                  <Form.Label>Données JSON *</Form.Label>
                  <Form.Control as="textarea" onChange={(event) => setForm({ ...form, donnees: event.target.value })} required rows={8} value={form.donnees} />
                  <Form.Text>La validation métier est effectuée par le serveur lors du traitement.</Form.Text>
                </Form.Group>
                <Button disabled={saving} type="submit">
                  {saving ? <Spinner animation="border" size="sm" /> : 'Envoyer pour synchronisation'}
                </Button>
              </Form>
            </div>
          </div>
        </div>
        <div className="col-lg-7">
          {success && !error && <Alert variant="success">{success}</Alert>}
          <div className="reference-table-wrap">
            <Table className="reference-table" hover responsive>
              <thead><tr><th>Opération</th><th>Campagne</th><th>Statut</th><th>Résultat / erreur</th><th /></tr></thead>
              <tbody>
                {loading ? (
                  <tr><td className="table-state" colSpan={5}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
                ) : operations.length === 0 ? (
                  <tr><td className="table-state" colSpan={5}>Aucune opération synchronisée.</td></tr>
                ) : operations.map((operation) => (
                  <tr key={operation.id}>
                    <td><div className="table-primary-text">{operation.type_operation}</div><div className="table-secondary-text">{operation.identifiant_operation}</div></td>
                    <td>{campaigns.find((campaign) => campaign.id === operation.campagne)?.reference ?? `#${operation.campagne}`}</td>
                    <td><Badge bg={operation.statut === 'TRAITEE' ? 'success-subtle' : operation.statut === 'ECHEC' || operation.statut === 'CONFLIT' ? 'danger-subtle' : 'light'} text={operation.statut === 'TRAITEE' ? 'success' : operation.statut === 'ECHEC' || operation.statut === 'CONFLIT' ? 'danger' : 'secondary'}>{operation.statut}</Badge></td>
                    <td className="small">{operation.erreur || (operation.resultat_serveur.identifiant as string | undefined) || (operation.resultat_serveur.reference as string | undefined) || '—'}</td>
                    <td className="text-end">
                      {operation.statut !== 'TRAITEE' && (
                        <Button aria-label={`Traiter l’opération ${operation.id}`} onClick={() => void processOperation(operation.id)} size="sm" variant="outline-primary">
                          Traiter
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <PaginationControls onChange={(nextPage) => { setLoading(true); setPage(nextPage) }} page={page} pageSize={pageSize} total={total} />
          </div>
        </div>
      </div>
    </section>
  )
}

export function CampagnesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('onglet') === 'synchronisations' ? 'synchronisations' : 'campagnes'
  return (
    <div className="page-content">
      <PageHeading
        description="Planifiez les campagnes de collecte, affectez les agents et suivez le traitement des opérations synchronisées."
        title="Campagnes et collecte"
      />
      <Nav
        activeKey={activeTab}
        className="reference-tabs"
        onSelect={(key) => setSearchParams(key === 'campagnes' ? {} : { onglet: key ?? 'campagnes' })}
        variant="tabs"
      >
        <Nav.Item><Nav.Link eventKey="campagnes">Campagnes</Nav.Link></Nav.Item>
        <Nav.Item><Nav.Link eventKey="synchronisations">Synchronisation</Nav.Link></Nav.Item>
      </Nav>
      {activeTab === 'synchronisations' ? (
        <div className="reference-tab-content">
          <div className="reference-tab-heading">
            <h2>Opérations synchronisées</h2>
            <p>Les opérations sont traitées par le serveur et restent idempotentes.</p>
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
