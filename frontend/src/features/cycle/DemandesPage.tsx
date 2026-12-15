import { useEffect, useMemo, useState, type FormEvent } from 'react'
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
import { apiErrorMessage, fetchAll, requireData } from './api'
import {
  requestStatusLabels,
  type Campaign,
  type CampaignCardType,
  type CardRequest,
  type CardRequestStatus,
  type PageResult,
  type PersonOption,
} from './types'

const pageSize = 25
const requestStatuses = Object.keys(requestStatusLabels) as CardRequestStatus[]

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

type RequestFormProps = {
  request?: CardRequest
  people: PersonOption[]
  structures: { id: number; nom: string; code: string }[]
  cardTypes: CampaignCardType[]
  campaigns: Campaign[]
  onHide: () => void
  onSaved: (request: CardRequest, documents: File[]) => Promise<void>
}

function RequestModal({
  request: editingRequest,
  people,
  structures,
  cardTypes,
  campaigns,
  onHide,
  onSaved,
}: RequestFormProps) {
  const [form, setForm] = useState(() => ({
    personne: editingRequest ? String(editingRequest.personne) : '',
    type_carte: editingRequest ? String(editingRequest.type_carte) : '',
    campagne: editingRequest?.campagne ? String(editingRequest.campagne) : '',
    origine: editingRequest?.origine ?? 'ADMINISTRATEUR',
    motif: editingRequest?.motif ?? 'PREMIERE_DELIVRANCE',
    informations_specifiques: Object.fromEntries(
      Object.entries(editingRequest?.informations_specifiques ?? {}).map(([key, value]) => [
        key,
        String(value),
      ]),
    ),
  }))
  const [documents, setDocuments] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedType = cardTypes.find((type) => type.id === Number(form.type_carte))

  function updateSpecific(code: string, value: string) {
    setForm((current) => ({
      ...current,
      informations_specifiques: {
        ...current.informations_specifiques,
        [code]: value,
      },
    }))
  }

  function specificValue(type: string, value: string): unknown {
    if (type === 'NOMBRE' && value !== '') {
      return Number(value)
    }
    if (type === 'STRUCTURE' && value !== '') {
      return Number(value)
    }
    if (type === 'BOOLEEN') {
      return value === 'true'
    }
    return value
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalidFile = documents.find(
      (file) =>
        file.size > 10 * 1024 * 1024
        || !/\.(pdf|jpe?g|png)$/i.test(file.name),
    )
    if (invalidFile) {
      setError(
        `${invalidFile.name} dépasse 10 Mo ou n’est pas un PDF, JPEG ou PNG.`,
      )
      return
    }
    if (selectedType?.documents_obligatoires && documents.length === 0 && !editingRequest) {
      setError('Ajoutez au moins un document justificatif pour ce type de carte.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const informationsSpecifiques = Object.fromEntries(
        Object.entries(form.informations_specifiques).map(([code, value]) => {
          const field = selectedType?.champs.find((item) => item.code === code)
          return [code, specificValue(field?.type_champ ?? '', value)]
        }),
      )
      const savedRequest = requireData(
        await apiRequest<CardRequest>(
          editingRequest ? `/demandes-cartes/${editingRequest.id}/` : '/demandes-cartes/',
          {
            method: editingRequest ? 'PATCH' : 'POST',
            body: JSON.stringify({
              personne: Number(form.personne),
              type_carte: Number(form.type_carte),
              campagne: form.campagne ? Number(form.campagne) : null,
              origine: form.origine,
              motif: form.motif,
              statut: editingRequest ? 'EN_ATTENTE_CONTROLE' : 'SOUMISE',
              informations_specifiques: informationsSpecifiques,
            }),
          },
        ),
      )
      await onSaved(savedRequest, documents)
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onHide={onHide} scrollable show size="lg">
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title>{editingRequest ? `Compléter ${editingRequest.reference}` : 'Nouvelle demande de carte'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="request-person">
                <Form.Label>Personne *</Form.Label>
                <Form.Select
                  onChange={(event) => setForm({ ...form, personne: event.target.value })}
                  required
                  value={form.personne}
                >
                  <option value="">Sélectionner une personne</option>
                  {people.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.prenoms} {person.nom} · {person.identifiant_interne}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="request-card-type">
                <Form.Label>Type de carte *</Form.Label>
                <Form.Select
                  onChange={(event) =>
                    setForm({
                      ...form,
                      type_carte: event.target.value,
                      informations_specifiques: Object.fromEntries(
                        (cardTypes.find((type) => type.id === Number(event.target.value))?.champs ?? [])
                          .filter((field) => field.actif)
                          .map((field) => [field.code, field.valeur_defaut]),
                      ),
                    })
                  }
                  required
                  value={form.type_carte}
                >
                  <option value="">Sélectionner un type</option>
                  {cardTypes.filter((type) => type.actif).map((type) => (
                    <option key={type.id} value={type.id}>{type.nom}</option>
                  ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="request-origin">
                <Form.Label>Origine *</Form.Label>
                <Form.Select
                  onChange={(event) => setForm({ ...form, origine: event.target.value })}
                  value={form.origine}
                >
                  {requestOrigins.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="request-motive">
                <Form.Label>Motif *</Form.Label>
                <Form.Select
                  onChange={(event) => setForm({ ...form, motif: event.target.value })}
                  value={form.motif}
                >
                  {requestMotives.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="request-campaign">
                <Form.Label>Campagne (facultatif)</Form.Label>
                <Form.Select
                  onChange={(event) => setForm({ ...form, campagne: event.target.value })}
                  value={form.campagne}
                >
                  <option value="">Aucune campagne</option>
                  {campaigns.filter((campaign) => ['ACTIVE', 'PLANIFIEE'].includes(campaign.statut)).map((campaign) => (
                    <option key={campaign.id} value={campaign.id}>{campaign.reference} · {campaign.nom}</option>
                  ))}
                </Form.Select>
              </Form.Group>
            </div>
          </div>

          {selectedType && selectedType.champs.filter((field) => field.actif).length > 0 && (
            <div className="reference-subsection">
              <div className="mb-3">
                <h3>Informations spécifiques</h3>
                <p>Champs configurés pour le type {selectedType.nom}.</p>
              </div>
              <div className="row g-3">
                {selectedType.champs.filter((field) => field.actif).map((field) => (
                  <div className="col-md-6" key={field.id ?? field.code}>
                    <Form.Group controlId={`request-field-${field.code}`}>
                      <Form.Label>{field.libelle}{field.obligatoire ? ' *' : ''}</Form.Label>
                      {field.type_champ === 'STRUCTURE' ? (
                        <Form.Select
                          onChange={(event) => updateSpecific(field.code, event.target.value)}
                          required={field.obligatoire}
                          value={form.informations_specifiques[field.code] ?? ''}
                        >
                          <option value="">Sélectionner une structure</option>
                          {structures.map((structure) => (
                            <option key={structure.id} value={structure.id}>
                              {structure.nom} · {structure.code}
                            </option>
                          ))}
                        </Form.Select>
                      ) : field.type_champ === 'LISTE' ? (
                        <Form.Select
                          onChange={(event) => updateSpecific(field.code, event.target.value)}
                          required={field.obligatoire}
                          value={form.informations_specifiques[field.code] ?? ''}
                        >
                          <option value="">Sélectionner</option>
                          {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                        </Form.Select>
                      ) : field.type_champ === 'BOOLEEN' ? (
                        <Form.Select
                          onChange={(event) => updateSpecific(field.code, event.target.value)}
                          required={field.obligatoire}
                          value={form.informations_specifiques[field.code] ?? ''}
                        >
                          <option value="">Sélectionner</option>
                          <option value="true">Oui</option>
                          <option value="false">Non</option>
                        </Form.Select>
                      ) : (
                        <Form.Control
                          maxLength={field.longueur_maximale ?? undefined}
                          onChange={(event) => updateSpecific(field.code, event.target.value)}
                          required={field.obligatoire}
                          type={field.type_champ === 'DATE' ? 'date' : field.type_champ === 'NOMBRE' ? 'number' : 'text'}
                          value={form.informations_specifiques[field.code] ?? ''}
                        />
                      )}
                    </Form.Group>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="reference-subsection">
            <h3 className="mb-3">Documents justificatifs</h3>
            <Form.Group controlId="request-documents">
              <Form.Label>Ajouter des documents (PDF, JPEG ou PNG, 10 Mo max. chacun)</Form.Label>
              <Form.Control
                accept=".pdf,.jpg,.jpeg,.png"
                multiple
                onChange={(event) => {
                  if (event.target instanceof HTMLInputElement) {
                    setDocuments(Array.from(event.target.files ?? []))
                  }
                }}
                type="file"
              />
            </Form.Group>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving} type="submit">
            {saving ? <Spinner animation="border" size="sm" /> : editingRequest ? 'Renvoyer au contrôle' : 'Soumettre la demande'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

export function DemandesPage() {
  const [items, setItems] = useState<CardRequest[]>([])
  const [people, setPeople] = useState<PersonOption[]>([])
  const [structures, setStructures] = useState<{ id: number; nom: string; code: string }[]>([])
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
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page) })
    if (query) params.set('recherche', query)
    if (statusFilter) params.set('statut', statusFilter)
    Promise.all([
      apiRequest<PageResult<CardRequest>>(`/demandes-cartes/?${params}`),
      fetchAll<PersonOption>('/personnes/'),
      fetchAll<{ id: number; nom: string; code: string }>('/structures/'),
      fetchAll<CampaignCardType>('/types-cartes/'),
      fetchAll<Campaign>('/campagnes/'),
    ])
      .then(([response, personItems, structureItems, types, campaignItems]) => {
        const pageData = requireData(response)
        if (active) {
          setItems(pageData.results)
          setTotal(pageData.count)
          setPeople(personItems)
          setStructures(structureItems)
          setCardTypes(types)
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
  }, [page, query, statusFilter, refresh])

  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people])
  const typeById = useMemo(() => new Map(cardTypes.map((type) => [type.id, type])), [cardTypes])
  const campaignById = useMemo(() => new Map(campaigns.map((campaign) => [campaign.id, campaign])), [campaigns])

  async function saved(request: CardRequest, files: File[]) {
    setModalOpen(false)
    setEditing(null)
    setSuccess(`Demande ${request.reference} soumise.`)
    setError(null)
    if (files.length > 0) {
      try {
        for (const file of files) {
          const body = new FormData()
          body.set('demande', String(request.id))
          body.set('libelle', file.name)
          body.set('fichier', file)
          requireData(await apiRequest('/documents-demandes/', { method: 'POST', body }))
        }
        setSuccess(`Demande ${request.reference} soumise avec ses documents.`)
      } catch (uploadError) {
        setError(`La demande ${request.reference} est créée, mais au moins un document n’a pas été transmis : ${apiErrorMessage(uploadError)}`)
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
        action={<Button onClick={() => { setEditing(null); setModalOpen(true) }}><i aria-hidden="true" className="bi bi-plus-lg me-2" />Nouvelle demande</Button>}
        description="Soumettez et suivez les demandes, leurs pièces justificatives et leur statut."
        title="Demandes de cartes"
      />
      {success && <Alert dismissible onClose={() => setSuccess(null)} variant="success">{success}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-toolbar">
        <Form className="reference-search" onSubmit={submitSearch} role="search">
          <i aria-hidden="true" className="bi bi-search" />
          <Form.Control aria-label="Rechercher une demande" onChange={(event) => setQueryInput(event.target.value)} placeholder="Référence ou nom de personne…" value={queryInput} />
          <Button type="submit" variant="outline-primary">Rechercher</Button>
        </Form>
        <div className="d-flex align-items-center gap-3">
          <Form.Select
            aria-label="Filtrer les demandes par statut"
            onChange={(event) => { setLoading(true); setPage(1); setStatusFilter(event.target.value) }}
            value={statusFilter}
          >
            <option value="">Tous les statuts</option>
            {requestStatuses.map((status) => <option key={status} value={status}>{requestStatusLabels[status]}</option>)}
          </Form.Select>
          <span className="small text-secondary">{total} demande(s)</span>
        </div>
      </div>
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead><tr><th>Référence / personne</th><th>Carte</th><th>Campagne</th><th>Motif</th><th>Date</th><th>Statut</th><th>Documents</th><th aria-label="Actions" /></tr></thead>
          <tbody>
            {loading ? (
              <tr><td className="table-state" colSpan={8}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
            ) : items.length === 0 ? (
              <tr><td className="table-state" colSpan={8}>Aucune demande trouvée.</td></tr>
            ) : items.map((item) => {
              const person = peopleById.get(item.personne)
              return (
                <tr key={item.id}>
                  <td><div className="table-primary-text">{item.reference}</div><div className="table-secondary-text">{person ? `${person.prenoms} ${person.nom}` : `Personne #${item.personne}`}</div></td>
                  <td>{typeById.get(item.type_carte)?.nom ?? `Type #${item.type_carte}`}</td>
                  <td>{item.campagne ? campaignById.get(item.campagne)?.reference ?? `#${item.campagne}` : '—'}</td>
                  <td>{requestMotives.find(([value]) => value === item.motif)?.[1] ?? item.motif}</td>
                  <td>{item.date_demande}</td>
                  <td><Badge bg={['VALIDEE', 'CONVERTIE'].includes(item.statut) ? 'success-subtle' : ['REFUSEE', 'ANNULEE'].includes(item.statut) ? 'danger-subtle' : 'light'} text={['VALIDEE', 'CONVERTIE'].includes(item.statut) ? 'success' : ['REFUSEE', 'ANNULEE'].includes(item.statut) ? 'danger' : 'secondary'}>{requestStatusLabels[item.statut]}</Badge></td>
                  <td>
                    {item.documents.length === 0 ? '—' : (
                      <div className="d-grid gap-1">
                        {item.documents.map((document) => (
                          <a href={document.fichier} key={document.id} rel="noreferrer" target="_blank">{document.libelle}</a>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="text-end">
                    {item.statut === 'A_CORRIGER' && (
                      <Button
                        onClick={() => { setEditing(item); setModalOpen(false) }}
                        size="sm"
                        variant="outline-primary"
                      >
                        Compléter
                      </Button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </Table>
        <PaginationControls onChange={(nextPage) => { setLoading(true); setPage(nextPage) }} page={page} pageSize={pageSize} total={total} />
      </div>
      {(modalOpen || editing) && (
        <RequestModal
          key={editing?.id ?? 'new-request'}
          campaigns={campaigns}
          cardTypes={cardTypes}
          onHide={() => { setModalOpen(false); setEditing(null) }}
          onSaved={saved}
          people={people}
          structures={structures}
          request={editing ?? undefined}
        />
      )}
    </div>
  )
}
