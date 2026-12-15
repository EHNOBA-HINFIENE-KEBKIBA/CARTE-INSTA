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
import { apiRequest } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { PaginationControls } from '../../shared/components/PaginationControls'
import { apiErrorMessage, fetchAll, requireData } from '../cycle/api'
import type { Campaign, CardRequest } from '../cycle/types'
import type { CampaignCardType } from '../cycle/types'
import {
  attributionStatusLabels,
  type Attribution,
  type AttributionStatus,
  type PersonName,
  type ProductionElement,
  type ProductionLot,
  type ProductionLotStatus,
  type ProductionStatus,
  type Reprint,
} from './types'

const pageSize = 25
const today = new Date().toISOString().slice(0, 10)

const productionStatusLabels: Record<ProductionStatus, string> = {
  A_PRODUIRE: 'À produire',
  EN_PRODUCTION: 'En production',
  PRODUIT: 'Produit',
  DEFECTUEUX: 'Défectueux',
  A_REIMPRIMER: 'À réimprimer',
  ANNULE: 'Annulé',
}

const lotStatusLabels: Record<ProductionLotStatus, string> = {
  PREPARE: 'Préparé',
  EXPORTE: 'Exporté',
  EN_COURS: 'En cours',
  PARTIELLEMENT_PRODUIT: 'Partiellement produit',
  PRODUIT: 'Produit',
  SUSPENDU: 'Suspendu',
  ANNULE: 'Annulé',
}

function AttributionModal({
  requests,
  attributions,
  onHide,
  onSaved,
}: {
  requests: CardRequest[]
  attributions: Attribution[]
  onHide: () => void
  onSaved: () => void
}) {
  const [requestId, setRequestId] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const eligible = requests.filter((request) => !attributions.some((item) => item.demande_origine === request.id))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const request = eligible.find((item) => item.id === Number(requestId))
    if (!request) {
      setError('Sélectionnez une demande validée qui n’a pas encore été attribuée.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest('/attributions/', {
        method: 'POST',
        body: JSON.stringify({
          personne: request.personne,
          type_carte: request.type_carte,
          demande_origine: request.id,
          campagne: request.campagne,
          date_debut_validite: startDate,
          date_fin_validite: endDate,
        }),
      }))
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
        <Modal.Header closeButton><Modal.Title>Créer une attribution</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="attribution-request">
            <Form.Label>Demande validée *</Form.Label>
            <Form.Select onChange={(event) => setRequestId(event.target.value)} required value={requestId}>
              <option value="">Sélectionner une demande</option>
              {eligible.map((request) => <option key={request.id} value={request.id}>{request.reference} · Personne #{request.personne}</option>)}
            </Form.Select>
            {eligible.length === 0 && <Form.Text>Aucune demande validée disponible.</Form.Text>}
          </Form.Group>
          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="attribution-start">
                <Form.Label>Début de validité *</Form.Label>
                <Form.Control onChange={(event) => setStartDate(event.target.value)} required type="date" value={startDate} />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="attribution-end">
                <Form.Label>Fin de validité *</Form.Label>
                <Form.Control min={startDate} onChange={(event) => setEndDate(event.target.value)} required type="date" value={endDate} />
              </Form.Group>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving || eligible.length === 0} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Créer'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function AttributionStatusModal({
  attribution,
  onHide,
  onSaved,
}: {
  attribution: Attribution
  onHide: () => void
  onSaved: () => void
}) {
  const [status, setStatus] = useState(attribution.statut)
  const [number, setNumber] = useState(attribution.numero_carte)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest(`/attributions/${attribution.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          statut: status,
          numero_carte: number,
          motif_historique: reason,
        }),
      }))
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
        <Modal.Header closeButton><Modal.Title>Mettre à jour {attribution.reference}</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="attribution-status">
            <Form.Label>Statut *</Form.Label>
            <Form.Select onChange={(event) => setStatus(event.target.value as AttributionStatus)} value={status}>
              {Object.entries(attributionStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Form.Select>
          </Form.Group>
          <Form.Group className="mb-3" controlId="attribution-card-number">
            <Form.Label>Numéro de carte</Form.Label>
            <Form.Control maxLength={100} onChange={(event) => setNumber(event.target.value)} value={number} />
          </Form.Group>
          <Form.Group controlId="attribution-history-reason">
            <Form.Label>Motif de l’historique</Form.Label>
            <Form.Control as="textarea" maxLength={500} onChange={(event) => setReason(event.target.value)} rows={2} value={reason} />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function LotModal({
  cardTypes,
  campaigns,
  onHide,
  onSaved,
}: {
  cardTypes: CampaignCardType[]
  campaigns: Campaign[]
  onHide: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({ type_carte: '', campagne: '', nombre_cartes: '0', observations: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest('/lots-production/', {
        method: 'POST',
        body: JSON.stringify({
          type_carte: Number(form.type_carte),
          campagne: form.campagne ? Number(form.campagne) : null,
          nombre_cartes: Number(form.nombre_cartes),
          observations: form.observations,
        }),
      }))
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
        <Modal.Header closeButton><Modal.Title>Nouveau lot de production</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="lot-card-type">
            <Form.Label>Type de carte *</Form.Label>
            <Form.Select onChange={(event) => setForm({ ...form, type_carte: event.target.value })} required value={form.type_carte}>
              <option value="">Sélectionner un type</option>
              {cardTypes.filter((type) => type.actif).map((type) => <option key={type.id} value={type.id}>{type.nom}</option>)}
            </Form.Select>
          </Form.Group>
          <Form.Group className="mb-3" controlId="lot-campaign">
            <Form.Label>Campagne</Form.Label>
            <Form.Select onChange={(event) => setForm({ ...form, campagne: event.target.value })} value={form.campagne}>
              <option value="">Aucune campagne</option>
              {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.reference} · {campaign.nom}</option>)}
            </Form.Select>
          </Form.Group>
          <Form.Group className="mb-3" controlId="lot-count">
            <Form.Label>Nombre de cartes</Form.Label>
            <Form.Control min={0} onChange={(event) => setForm({ ...form, nombre_cartes: event.target.value })} type="number" value={form.nombre_cartes} />
          </Form.Group>
          <Form.Group controlId="lot-notes">
            <Form.Label>Observations</Form.Label>
            <Form.Control as="textarea" onChange={(event) => setForm({ ...form, observations: event.target.value })} rows={3} value={form.observations} />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Créer le lot'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function ElementModal({
  lot,
  element,
  attributions,
  onHide,
  onSaved,
}: {
  lot: ProductionLot
  element: ProductionElement | null
  attributions: Attribution[]
  onHide: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    attribution: element ? String(element.attribution) : '',
    numero_carte: element?.numero_carte ?? '',
    statut: element?.statut ?? ('A_PRODUIRE' as ProductionStatus),
    motif_defectuosite: element?.motif_defectuosite ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alreadyInLot = new Set(lot.elements.map((item) => item.attribution))
  const eligibleAttributions = attributions.filter((item) =>
    item.type_carte === lot.type_carte
    && ['PRETE_PRODUCTION', 'EN_PRODUCTION', 'PRODUITE'].includes(item.statut)
    && (!alreadyInLot.has(item.id) || item.id === element?.attribution),
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload = {
        lot: lot.id,
        attribution: Number(form.attribution),
        numero_carte: form.numero_carte,
        statut: form.statut,
        motif_defectuosite: form.motif_defectuosite,
      }
      requireData(await apiRequest(
        element ? `/elements-production/${element.id}/` : '/elements-production/',
        { method: element ? 'PATCH' : 'POST', body: JSON.stringify(payload) },
      ))
      if (form.statut === 'PRODUIT') {
        const attribution = attributions.find((item) => item.id === Number(form.attribution))
        if (attribution && attribution.statut !== 'PRODUITE') {
          try {
            requireData(await apiRequest(`/attributions/${attribution.id}/`, {
              method: 'PATCH',
              body: JSON.stringify({
                statut: 'PRODUITE',
                numero_carte: form.numero_carte,
                motif_historique: `Production enregistrée dans le lot ${lot.reference}`,
              }),
            }))
          } catch (statusError) {
            throw new Error(`L’élément de production est enregistré, mais la mise à jour de l’attribution a échoué : ${apiErrorMessage(statusError)}`)
          }
        }
      }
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
        <Modal.Header closeButton><Modal.Title>{element ? 'Mettre à jour une carte' : `Ajouter une carte · ${lot.reference}`}</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          {!element && (
            <Form.Group className="mb-3" controlId="element-attribution">
              <Form.Label>Attribution *</Form.Label>
              <Form.Select onChange={(event) => setForm({ ...form, attribution: event.target.value })} required value={form.attribution}>
                <option value="">Sélectionner une attribution</option>
                {eligibleAttributions.map((item) => <option key={item.id} value={item.id}>{item.reference} · Personne #{item.personne}</option>)}
              </Form.Select>
              {eligibleAttributions.length === 0 && <Form.Text>Aucune attribution prête pour ce type de carte n’est disponible.</Form.Text>}
            </Form.Group>
          )}
          <Form.Group className="mb-3" controlId="element-card-number">
            <Form.Label>Numéro de carte</Form.Label>
            <Form.Control maxLength={100} onChange={(event) => setForm({ ...form, numero_carte: event.target.value })} value={form.numero_carte} />
          </Form.Group>
          <Form.Group className="mb-3" controlId="element-status">
            <Form.Label>Statut *</Form.Label>
            <Form.Select onChange={(event) => setForm({ ...form, statut: event.target.value as ProductionStatus })} value={form.statut}>
              {Object.entries(productionStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Form.Select>
          </Form.Group>
          {['DEFECTUEUX', 'A_REIMPRIMER'].includes(form.statut) && (
            <Form.Group controlId="element-defect-reason">
              <Form.Label>Motif obligatoire *</Form.Label>
              <Form.Control as="textarea" maxLength={500} onChange={(event) => setForm({ ...form, motif_defectuosite: event.target.value })} required rows={3} value={form.motif_defectuosite} />
            </Form.Group>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving || (!element && eligibleAttributions.length === 0)} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function ReprintModal({
  element,
  onHide,
  onSaved,
}: {
  element: ProductionElement
  onHide: () => void
  onSaved: () => void
}) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest('/reimpressions/', {
        method: 'POST',
        body: JSON.stringify({
          attribution: element.attribution,
          element_production: element.id,
          motif: reason,
        }),
      }))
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
        <Modal.Header closeButton><Modal.Title>Demander une réimpression</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group controlId="reprint-reason">
            <Form.Label>Motif *</Form.Label>
            <Form.Control as="textarea" onChange={(event) => setReason(event.target.value)} required rows={3} value={reason} />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Créer la réimpression'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function AttributionsPanel() {
  const [items, setItems] = useState<Attribution[]>([])
  const [allAttributions, setAllAttributions] = useState<Attribution[]>([])
  const [requests, setRequests] = useState<CardRequest[]>([])
  const [people, setPeople] = useState<PersonName[]>([])
  const [cardTypes, setCardTypes] = useState<CampaignCardType[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Attribution | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page) })
    if (statusFilter) params.set('statut', statusFilter)
    Promise.all([
      apiRequest<{ count: number; next: string | null; previous: string | null; results: Attribution[] }>(`/attributions/?${params}`),
      fetchAll<Attribution>('/attributions/'),
      fetchAll<CardRequest>('/demandes-cartes/?statut=VALIDEE'),
      fetchAll<PersonName>('/personnes/'),
      fetchAll<CampaignCardType>('/types-cartes/'),
    ])
      .then(([response, attributionItems, validRequests, peopleItems, cardTypeItems]) => {
        const pageData = requireData(response)
        if (active) {
          setItems(pageData.results)
          setTotal(pageData.count)
          setAllAttributions(attributionItems)
          setRequests(validRequests)
          setPeople(peopleItems)
          setCardTypes(cardTypeItems)
          setError(null)
        }
      })
      .catch((loadError: unknown) => { if (active) setError(apiErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, statusFilter, refresh])

  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people])
  const cardTypesById = useMemo(() => new Map(cardTypes.map((type) => [type.id, type])), [cardTypes])

  function saved() {
    setCreateOpen(false)
    setEditing(null)
    setLoading(true)
    setRefresh((current) => current + 1)
  }

  return (
    <section>
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-toolbar">
        <Form.Select aria-label="Filtrer les attributions" onChange={(event) => { setLoading(true); setPage(1); setStatusFilter(event.target.value) }} style={{ maxWidth: 250 }} value={statusFilter}>
          <option value="">Tous les statuts</option>
          {Object.entries(attributionStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Form.Select>
        <div className="d-flex align-items-center gap-3">
          <span className="small text-secondary">{total} attribution(s)</span>
          <Button onClick={() => setCreateOpen(true)}><i aria-hidden="true" className="bi bi-plus-lg me-2" />Créer une attribution</Button>
        </div>
      </div>
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead><tr><th>Attribution / personne</th><th>Carte</th><th>Validité</th><th>Numéro</th><th>Statut</th><th>Historique</th><th /></tr></thead>
          <tbody>
            {loading ? <tr><td className="table-state" colSpan={7}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
              : items.length === 0 ? <tr><td className="table-state" colSpan={7}>Aucune attribution.</td></tr>
                : items.map((item) => (
                  <tr key={item.id}>
                    <td><div className="table-primary-text">{item.reference}</div><div className="table-secondary-text">{peopleById.get(item.personne) ? `${peopleById.get(item.personne)?.prenoms} ${peopleById.get(item.personne)?.nom}` : `Personne #${item.personne}`}</div></td>
                    <td>{cardTypesById.get(item.type_carte)?.nom ?? `Type #${item.type_carte}`}</td>
                    <td>{item.date_debut_validite} – {item.date_fin_validite}</td>
                    <td>{item.numero_carte || '—'}</td>
                    <td><Badge bg={['ACTIVE', 'PRODUITE'].includes(item.statut) ? 'success-subtle' : 'light'} text={['ACTIVE', 'PRODUITE'].includes(item.statut) ? 'success' : 'secondary'}>{attributionStatusLabels[item.statut]}</Badge></td>
                    <td>{item.historique.length}</td>
                    <td className="text-end"><Button aria-label={`Modifier ${item.reference}`} onClick={() => setEditing(item)} size="sm" variant="outline-secondary"><i aria-hidden="true" className="bi bi-pencil" /></Button></td>
                  </tr>
                ))}
          </tbody>
        </Table>
        <PaginationControls onChange={(nextPage) => { setLoading(true); setPage(nextPage) }} page={page} pageSize={pageSize} total={total} />
      </div>
      {createOpen && <AttributionModal attributions={allAttributions} onHide={() => setCreateOpen(false)} onSaved={saved} requests={requests} />}
      {editing && <AttributionStatusModal attribution={editing} onHide={() => setEditing(null)} onSaved={saved} />}
    </section>
  )
}

function LotsPanel() {
  const [lots, setLots] = useState<ProductionLot[]>([])
  const [attributions, setAttributions] = useState<Attribution[]>([])
  const [cardTypes, setCardTypes] = useState<CampaignCardType[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [elements, setElements] = useState<ProductionElement[]>([])
  const [reprints, setReprints] = useState<Reprint[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [createLotOpen, setCreateLotOpen] = useState(false)
  const [selectedLot, setSelectedLot] = useState<ProductionLot | null>(null)
  const [addingElement, setAddingElement] = useState(false)
  const [editingElement, setEditingElement] = useState<ProductionElement | null>(null)
  const [reprinting, setReprinting] = useState<ProductionElement | null>(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest<{ count: number; next: string | null; previous: string | null; results: ProductionLot[] }>(`/lots-production/?page=${page}`),
      fetchAll<Attribution>('/attributions/'),
      fetchAll<CampaignCardType>('/types-cartes/'),
      fetchAll<Campaign>('/campagnes/'),
      fetchAll<ProductionElement>('/elements-production/'),
      fetchAll<Reprint>('/reimpressions/'),
    ])
      .then(([response, attributionItems, types, campaignItems, elementItems, reprintItems]) => {
        const pageData = requireData(response)
        if (active) {
          setLots(pageData.results)
          setTotal(pageData.count)
          setAttributions(attributionItems)
          setCardTypes(types)
          setCampaigns(campaignItems)
          setElements(elementItems)
          setReprints(reprintItems)
          setError(null)
        }
      })
      .catch((loadError: unknown) => { if (active) setError(apiErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, refresh])

  const attrById = useMemo(() => new Map(attributions.map((item) => [item.id, item])), [attributions])
  const typeById = useMemo(() => new Map(cardTypes.map((item) => [item.id, item])), [cardTypes])
  const campaignById = useMemo(() => new Map(campaigns.map((item) => [item.id, item])), [campaigns])

  function saved(message: string) {
    setCreateLotOpen(false)
    setSelectedLot(null)
    setAddingElement(false)
    setEditingElement(null)
    setReprinting(null)
    setSuccess(message)
    setError(null)
    setLoading(true)
    setRefresh((current) => current + 1)
  }

  async function updateLotStatus(lot: ProductionLot, status: ProductionLotStatus) {
    setError(null)
    try {
      requireData(await apiRequest(`/lots-production/${lot.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ statut: status }),
      }))
      saved('Statut du lot mis à jour.')
    } catch (statusError) {
      setError(apiErrorMessage(statusError))
    }
  }

  return (
    <section>
      {success && <Alert dismissible onClose={() => setSuccess(null)} variant="success">{success}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-toolbar">
        <span className="small text-secondary">{total} lot(s)</span>
        <Button onClick={() => setCreateLotOpen(true)}><i aria-hidden="true" className="bi bi-plus-lg me-2" />Nouveau lot</Button>
      </div>
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead><tr><th>Lot</th><th>Type</th><th>Campagne</th><th>Cartes</th><th>Statut</th><th>Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td className="table-state" colSpan={6}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
              : lots.length === 0 ? <tr><td className="table-state" colSpan={6}>Aucun lot de production.</td></tr>
                : lots.map((lot) => {
                  const lotElements = elements.filter((element) => element.lot === lot.id)
                  return (
                    <tr key={lot.id}>
                      <td><div className="table-primary-text">{lot.reference}</div><div className="table-secondary-text">{lot.observations}</div></td>
                      <td>{typeById.get(lot.type_carte)?.nom ?? `Type #${lot.type_carte}`}</td>
                      <td>{lot.campagne ? campaignById.get(lot.campagne)?.nom ?? `#${lot.campagne}` : '—'}</td>
                      <td>{lotElements.length} / {lot.nombre_cartes}</td>
                      <td>
                        <Form.Select aria-label={`Statut du lot ${lot.reference}`} onChange={(event) => void updateLotStatus(lot, event.target.value as ProductionLotStatus)} size="sm" value={lot.statut}>
                          {Object.entries(lotStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </Form.Select>
                      </td>
                      <td>
                        <div className="d-flex justify-content-end gap-2">
                          <Button onClick={() => { setSelectedLot({ ...lot, elements: lotElements }); setAddingElement(true) }} size="sm" variant="outline-primary">Ajouter carte</Button>
                          <Button onClick={() => setSelectedLot({ ...lot, elements: lotElements })} size="sm" variant="outline-secondary">Voir {lotElements.length} cartes</Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
          </tbody>
        </Table>
        <PaginationControls onChange={(nextPage) => { setLoading(true); setPage(nextPage) }} page={page} pageSize={pageSize} total={total} />
      </div>

      {selectedLot && !addingElement && !editingElement && !reprinting && (
        <Modal onHide={() => setSelectedLot(null)} show size="lg">
          <Modal.Header closeButton><Modal.Title>{selectedLot.reference} · Cartes du lot</Modal.Title></Modal.Header>
          <Modal.Body>
            <div className="d-flex justify-content-end mb-3">
              <Button onClick={() => setAddingElement(true)} variant="primary">Nouvel élément</Button>
            </div>
            <Table hover responsive size="sm">
              <thead><tr><th>Attribution</th><th>N° carte</th><th>Statut</th><th>Défaut / réimpressions</th><th /></tr></thead>
              <tbody>
                {selectedLot.elements.length === 0 ? <tr><td className="text-center text-secondary p-4" colSpan={5}>Aucune carte dans ce lot.</td></tr>
                  : selectedLot.elements.map((element) => (
                    <tr key={element.id}>
                      <td>{attrById.get(element.attribution)?.reference ?? `#${element.attribution}`}</td>
                      <td>{element.numero_carte || '—'}</td>
                      <td>{productionStatusLabels[element.statut]}</td>
                      <td>{element.motif_defectuosite || reprints.filter((item) => item.element_production === element.id).length || '—'}</td>
                      <td className="text-end">
                        <div className="d-flex justify-content-end gap-1">
                          <Button aria-label="Modifier l’élément" onClick={() => setEditingElement(element)} size="sm" variant="outline-secondary"><i aria-hidden="true" className="bi bi-pencil" /></Button>
                          <Button aria-label="Demander une réimpression" onClick={() => setReprinting(element)} size="sm" variant="outline-warning"><i aria-hidden="true" className="bi bi-arrow-repeat" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </Table>
          </Modal.Body>
        </Modal>
      )}
      {createLotOpen && <LotModal cardTypes={cardTypes} campaigns={campaigns} onHide={() => setCreateLotOpen(false)} onSaved={() => saved('Lot de production créé.')} />}
      {selectedLot && addingElement && (
        <ElementModal
          attributions={attributions}
          element={null}
          lot={selectedLot}
          onHide={() => setAddingElement(false)}
          onSaved={() => saved('Élément de production enregistré.')}
        />
      )}
      {editingElement && selectedLot && (
        <ElementModal
          attributions={attributions}
          element={editingElement}
          lot={selectedLot}
          onHide={() => setEditingElement(null)}
          onSaved={() => saved('Élément de production mis à jour.')}
        />
      )}
      {reprinting && <ReprintModal element={reprinting} onHide={() => setReprinting(null)} onSaved={() => saved('Demande de réimpression enregistrée.')} />}
    </section>
  )
}

export function ProductionPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('onglet') === 'lots' ? 'lots' : 'attributions'
  return (
    <div className="page-content">
      <PageHeading
        description="Préparez les attributions, organisez les lots, suivez chaque carte et consignez les réimpressions."
        title="Production des cartes"
      />
      <Nav activeKey={activeTab} className="reference-tabs" onSelect={(key) => setSearchParams(key === 'attributions' ? {} : { onglet: key ?? 'attributions' })} variant="tabs">
        <Nav.Item><Nav.Link eventKey="attributions">Attributions</Nav.Link></Nav.Item>
        <Nav.Item><Nav.Link eventKey="lots">Lots de production</Nav.Link></Nav.Item>
      </Nav>
      <div className="reference-tab-content">
        {activeTab === 'lots' ? <LotsPanel /> : <AttributionsPanel />}
      </div>
    </div>
  )
}
