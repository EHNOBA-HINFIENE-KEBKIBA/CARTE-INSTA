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
import { apiErrorMessage, fetchAll, requireData } from '../cycle/api'
import { requestStatusLabels, type CardRequest } from '../cycle/types'

type ControlRecord = {
  id: number
  demande: number
  controleur: number
  decision: 'ACCEPTEE' | 'A_CORRIGER' | 'REFUSEE'
  commentaire: string
  cree_le: string
}

type FinalDecision = {
  id: number
  demande: number
  responsable: number
  decision: 'VALIDEE' | 'A_CORRIGER' | 'REFUSEE'
  commentaire: string
  cree_le: string
}

type Correction = {
  id: number
  demande: number
  auteur: number
  champ_concerne: string
  description: string
  resolue: boolean
  cree_le: string
  resolue_le: string | null
}

type RequestPerson = { id: number; nom: string; prenoms: string }

const controlLabels = {
  ACCEPTEE: 'Contrôle accepté',
  A_CORRIGER: 'À corriger',
  REFUSEE: 'Refusée',
} as const

const finalLabels = {
  VALIDEE: 'Validée',
  A_CORRIGER: 'À corriger',
  REFUSEE: 'Refusée',
} as const

function ControlModal({
  request,
  onHide,
  onSaved,
}: {
  request: CardRequest
  onHide: () => void
  onSaved: () => void
}) {
  const [decision, setDecision] = useState<ControlRecord['decision']>('ACCEPTEE')
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest('/controles/', {
        method: 'POST',
        body: JSON.stringify({ demande: request.id, decision, commentaire: comment }),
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
        <Modal.Header closeButton><Modal.Title>Contrôler {request.reference}</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="control-decision">
            <Form.Label>Décision *</Form.Label>
            <Form.Select onChange={(event) => setDecision(event.target.value as ControlRecord['decision'])} value={decision}>
              {Object.entries(controlLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Form.Select>
          </Form.Group>
          <Form.Group controlId="control-comment">
            <Form.Label>{decision === 'ACCEPTEE' ? 'Commentaire' : 'Motif *'}</Form.Label>
            <Form.Control
              as="textarea"
              onChange={(event) => setComment(event.target.value)}
              required={decision !== 'ACCEPTEE'}
              rows={4}
              value={comment}
            />
          </Form.Group>
          <div className="form-text mt-2">
            Le changement de statut est effectué par l’API après validation de la décision.
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer le contrôle'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function FinalModal({
  request,
  onHide,
  onSaved,
}: {
  request: CardRequest
  onHide: () => void
  onSaved: () => void
}) {
  const [decision, setDecision] = useState<FinalDecision['decision']>('VALIDEE')
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest('/validations-finales/', {
        method: 'POST',
        body: JSON.stringify({ demande: request.id, decision, commentaire: comment }),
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
        <Modal.Header closeButton><Modal.Title>Décision finale · {request.reference}</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="final-decision">
            <Form.Label>Décision *</Form.Label>
            <Form.Select onChange={(event) => setDecision(event.target.value as FinalDecision['decision'])} value={decision}>
              {Object.entries(finalLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Form.Select>
          </Form.Group>
          <Form.Group controlId="final-comment">
            <Form.Label>{decision === 'VALIDEE' ? 'Commentaire' : 'Motif *'}</Form.Label>
            <Form.Control
              as="textarea"
              onChange={(event) => setComment(event.target.value)}
              required={decision !== 'VALIDEE'}
              rows={4}
              value={comment}
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer la décision'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function CorrectionsModal({
  request,
  corrections,
  onHide,
  onChanged,
}: {
  request: CardRequest
  corrections: Correction[]
  onHide: () => void
  onChanged: () => void
}) {
  const [field, setField] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const related = corrections.filter((correction) => correction.demande === request.id)

  async function createCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest('/corrections/', {
        method: 'POST',
        body: JSON.stringify({
          demande: request.id,
          champ_concerne: field,
          description,
        }),
      }))
      setField('')
      setDescription('')
      onChanged()
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  async function resolveCorrection(correction: Correction) {
    setError(null)
    try {
      requireData(await apiRequest(`/corrections/${correction.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ resolue: true }),
      }))
      onChanged()
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    }
  }

  return (
    <Modal onHide={onHide} scrollable show>
      <Modal.Header closeButton><Modal.Title>Corrections · {request.reference}</Modal.Title></Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        <div className="d-grid gap-2 mb-4">
          {related.length === 0 ? <div className="empty-inline-state">Aucune correction enregistrée.</div> : related.map((correction) => (
            <div className="rounded border p-3" key={correction.id}>
              <div className="d-flex justify-content-between gap-2">
                <strong className="small">{correction.champ_concerne || 'Dossier'}</strong>
                <Badge bg={correction.resolue ? 'success-subtle' : 'warning-subtle'} text={correction.resolue ? 'success' : 'warning'}>{correction.resolue ? 'Résolue' : 'À traiter'}</Badge>
              </div>
              <p className="mb-2 mt-2 small">{correction.description}</p>
              {!correction.resolue && <Button onClick={() => void resolveCorrection(correction)} size="sm" variant="outline-success">Marquer résolue</Button>}
            </div>
          ))}
        </div>
        <Form onSubmit={createCorrection}>
          <h3 className="h6">Ajouter une correction</h3>
          <Form.Group className="mb-2" controlId="correction-field">
            <Form.Label>Champ concerné</Form.Label>
            <Form.Control maxLength={100} onChange={(event) => setField(event.target.value)} value={field} />
          </Form.Group>
          <Form.Group className="mb-3" controlId="correction-description">
            <Form.Label>Description *</Form.Label>
            <Form.Control as="textarea" onChange={(event) => setDescription(event.target.value)} required rows={3} value={description} />
          </Form.Group>
          <Button disabled={saving} type="submit" variant="primary">{saving ? <Spinner animation="border" size="sm" /> : 'Ajouter'}</Button>
        </Form>
      </Modal.Body>
    </Modal>
  )
}

export function ValidationPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const canControl = ['SUPER_ADMIN', 'ADMIN', 'CONTROLEUR'].includes(user?.role ?? '')
  const canDecideFinally = ['SUPER_ADMIN', 'ADMIN', 'RESPONSABLE_VALIDATION'].includes(
    user?.role ?? '',
  )
  const [controls, setControls] = useState<ControlRecord[]>([])
  const [corrections, setCorrections] = useState<Correction[]>([])
  const [finalDecisions, setFinalDecisions] = useState<FinalDecision[]>([])
  const [controlQueue, setControlQueue] = useState<CardRequest[]>([])
  const [finalQueue, setFinalQueue] = useState<CardRequest[]>([])
  const [people, setPeople] = useState<RequestPerson[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<CardRequest | null>(null)
  const [modal, setModal] = useState<'control' | 'final' | 'corrections' | null>(null)
  const [refresh, setRefresh] = useState(0)

  const requestedTab = searchParams.get('onglet')
  const activeTab = requestedTab === 'finale' && canDecideFinally
    ? 'finale'
    : canControl
      ? 'controle'
      : 'finale'
  useEffect(() => {
    let active = true
    Promise.all([
      canControl ? fetchAll<CardRequest>('/demandes-cartes/?statut=SOUMISE') : Promise.resolve([] as CardRequest[]),
      canControl ? fetchAll<CardRequest>('/demandes-cartes/?statut=EN_ATTENTE_CONTROLE') : Promise.resolve([] as CardRequest[]),
      canControl ? fetchAll<CardRequest>('/demandes-cartes/?statut=A_CORRIGER') : Promise.resolve([] as CardRequest[]),
      canDecideFinally ? fetchAll<CardRequest>('/demandes-cartes/?statut=CONTROLEE') : Promise.resolve([] as CardRequest[]),
      canDecideFinally ? fetchAll<CardRequest>('/demandes-cartes/?statut=EN_ATTENTE_VALIDATION') : Promise.resolve([] as CardRequest[]),
      canControl ? fetchAll<ControlRecord>('/controles/') : Promise.resolve([] as ControlRecord[]),
      canControl ? fetchAll<Correction>('/corrections/') : Promise.resolve([] as Correction[]),
      canDecideFinally ? fetchAll<FinalDecision>('/validations-finales/') : Promise.resolve([] as FinalDecision[]),
      fetchAll<RequestPerson>('/personnes/'),
    ])
      .then(([submitted, waiting, correctionsNeeded, controlled, waitingFinal, controlItems, correctionItems, finalItems, personItems]) => {
        if (active) {
          setControlQueue([...submitted, ...waiting, ...correctionsNeeded])
          setFinalQueue([...controlled, ...waitingFinal])
          setControls(controlItems)
          setCorrections(correctionItems)
          setFinalDecisions(finalItems)
          setPeople(personItems)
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
  }, [canControl, canDecideFinally, refresh])

  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people])

  function saved() {
    setModal(null)
    setSelected(null)
    setLoading(true)
    setRefresh((current) => current + 1)
  }

  const queue = activeTab === 'controle' ? controlQueue : finalQueue
  const visibleQueue = queue
    .filter((request, index, list) => list.findIndex((other) => other.id === request.id) === index)

  return (
    <div className="page-content">
      <PageHeading
        description="Traitez les dossiers en file de contrôle, demandez des corrections et enregistrez les décisions finales."
        title="Contrôle et validation"
      />
      {error && <Alert variant="danger">{error}</Alert>}
      <Nav
        activeKey={activeTab}
        className="reference-tabs"
        onSelect={(key) => setSearchParams(key === 'controle' ? {} : { onglet: key ?? 'controle' })}
        variant="tabs"
      >
        {canControl && <Nav.Item><Nav.Link eventKey="controle">Contrôle interne</Nav.Link></Nav.Item>}
        {canDecideFinally && <Nav.Item><Nav.Link eventKey="finale">Validation finale</Nav.Link></Nav.Item>}
      </Nav>
      <div className="reference-tab-content">
        <div className="reference-tab-heading">
          <h2>{activeTab === 'controle' ? 'File de contrôle' : 'File de validation finale'}</h2>
          <p>
            {activeTab === 'controle'
              ? 'Une demande ne peut pas être contrôlée par le collecteur qui l’a créée.'
              : 'Seules les demandes contrôlées ou transmises à la validation finale sont listées.'}
          </p>
        </div>
        <div className="reference-table-wrap">
          <Table className="reference-table" hover responsive>
            <thead><tr><th>Demande / personne</th><th>Date</th><th>Statut</th><th>Documents</th><th>Dernière décision</th><th>Corrections</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {loading ? (
                <tr><td className="table-state" colSpan={7}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
              ) : visibleQueue.length === 0 ? (
                <tr><td className="table-state" colSpan={7}>Aucune demande dans cette file.</td></tr>
              ) : visibleQueue.map((request) => {
                const person = peopleById.get(request.personne)
                const relatedControls = controls.filter((item) => item.demande === request.id)
                const relatedFinal = finalDecisions.filter((item) => item.demande === request.id)
                const lastDecision = activeTab === 'controle' ? relatedControls[0] : relatedFinal[0]
                const relatedCorrections = corrections.filter((item) => item.demande === request.id)
                return (
                  <tr key={request.id}>
                    <td><div className="table-primary-text">{request.reference}</div><div className="table-secondary-text">{person ? `${person.prenoms} ${person.nom}` : `Personne #${request.personne}`}</div></td>
                    <td>{request.date_demande}</td>
                    <td><Badge bg={request.statut === 'A_CORRIGER' ? 'warning-subtle' : 'light'} text={request.statut === 'A_CORRIGER' ? 'warning' : 'secondary'}>{requestStatusLabels[request.statut]}</Badge></td>
                    <td>
                      {request.documents.length === 0 ? '—' : (
                        <div className="d-grid gap-1">
                          {request.documents.map((document) => (
                            <a href={document.fichier} key={document.id} rel="noreferrer" target="_blank">
                              {document.libelle}
                            </a>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>{lastDecision ? (activeTab === 'controle' ? controlLabels[(lastDecision as ControlRecord).decision] : finalLabels[(lastDecision as FinalDecision).decision]) : '—'}</td>
                    <td>{relatedCorrections.filter((item) => !item.resolue).length} en attente</td>
                    <td className="text-end">
                      <div className="d-flex justify-content-end gap-2">
                        {canControl && <Button aria-label={`Gérer les corrections de ${request.reference}`} onClick={() => { setSelected(request); setModal('corrections') }} size="sm" variant="outline-secondary">Corrections</Button>}
                        <Button onClick={() => { setSelected(request); setModal(activeTab === 'controle' ? 'control' : 'final') }} size="sm" variant="primary">
                          {activeTab === 'controle' ? 'Contrôler' : 'Décider'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        </div>
      </div>
      {selected && modal === 'control' && <ControlModal onHide={() => setModal(null)} onSaved={saved} request={selected} />}
      {selected && modal === 'final' && <FinalModal onHide={() => setModal(null)} onSaved={saved} request={selected} />}
      {selected && modal === 'corrections' && (
        <CorrectionsModal
          corrections={corrections}
          onChanged={() => { setLoading(true); setRefresh((current) => current + 1) }}
          onHide={() => setModal(null)}
          request={selected}
        />
      )}
    </div>
  )
}
