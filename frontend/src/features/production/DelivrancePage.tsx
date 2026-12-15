import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Alert, Badge, Button, Form, Modal, Spinner, Table } from 'react-bootstrap'
import { apiRequest } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { apiErrorMessage, fetchAll, requireData } from '../cycle/api'
import { attributionStatusLabels, type Attribution, type Delivery, type DeliveryStatus, type PersonName } from './types'

const today = new Date().toISOString().slice(0, 10)

const deliveryStatusLabels: Record<DeliveryStatus, string> = {
  DELIVREE: 'Délivrée',
  REFUSEE: 'Refusée',
  INDISPONIBLE: 'Bénéficiaire indisponible',
}

function DeliveryModal({
  attributions,
  existing,
  onHide,
  onSaved,
}: {
  attributions: Attribution[]
  existing: Delivery[]
  onHide: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    attribution: '',
    beneficiaire_identifie: false,
    date_remise: today,
    statut: 'DELIVREE' as DeliveryStatus,
    observation: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const eligible = attributions.filter((attribution) =>
    ['PRODUITE', 'PRETE_DELIVRANCE', 'DELIVREE', 'ACTIVE'].includes(attribution.statut)
    && !existing.some((delivery) => delivery.attribution === attribution.id && delivery.statut === 'DELIVREE'),
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest('/delivrances/', {
        method: 'POST',
        body: JSON.stringify({ ...form, attribution: Number(form.attribution) }),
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
        <Modal.Header closeButton><Modal.Title>Enregistrer une remise</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="delivery-attribution">
            <Form.Label>Carte produite *</Form.Label>
            <Form.Select onChange={(event) => setForm({ ...form, attribution: event.target.value })} required value={form.attribution}>
              <option value="">Sélectionner une carte</option>
              {eligible.map((attribution) => (
                <option key={attribution.id} value={attribution.id}>
                  {attribution.reference} · {attribution.numero_carte || `Personne #${attribution.personne}`}
                </option>
              ))}
            </Form.Select>
            {eligible.length === 0 && <Form.Text>Aucune carte produite n’est disponible pour remise.</Form.Text>}
          </Form.Group>
          <Form.Group className="mb-3" controlId="delivery-date">
            <Form.Label>Date de remise *</Form.Label>
            <Form.Control onChange={(event) => setForm({ ...form, date_remise: event.target.value })} required type="date" value={form.date_remise} />
          </Form.Group>
          <Form.Group className="mb-3" controlId="delivery-status">
            <Form.Label>Résultat *</Form.Label>
            <Form.Select onChange={(event) => setForm({ ...form, statut: event.target.value as DeliveryStatus })} value={form.statut}>
              {Object.entries(deliveryStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Form.Select>
          </Form.Group>
          {form.statut === 'DELIVREE' && (
            <Form.Check
              checked={form.beneficiaire_identifie}
              id="beneficiary-identified"
              label="J’ai vérifié l’identité du bénéficiaire *"
              onChange={(event) => setForm({ ...form, beneficiaire_identifie: event.target.checked })}
              required
            />
          )}
          <Form.Group className="mt-3" controlId="delivery-observation">
            <Form.Label>Observation</Form.Label>
            <Form.Control as="textarea" onChange={(event) => setForm({ ...form, observation: event.target.value })} rows={3} value={form.observation} />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving || eligible.length === 0} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer la remise'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

export function DelivrancePage() {
  const [items, setItems] = useState<Delivery[]>([])
  const [attributions, setAttributions] = useState<Attribution[]>([])
  const [people, setPeople] = useState<PersonName[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAll<Delivery>('/delivrances/'),
      fetchAll<Attribution>('/attributions/'),
      fetchAll<PersonName>('/personnes/'),
    ])
      .then(([deliveryItems, attributionItems, peopleItems]) => {
        if (active) {
          setItems(deliveryItems)
          setAttributions(attributionItems)
          setPeople(peopleItems)
          setError(null)
        }
      })
      .catch((loadError: unknown) => { if (active) setError(apiErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  const attributionById = useMemo(() => new Map(attributions.map((item) => [item.id, item])), [attributions])
  const peopleById = useMemo(() => new Map(people.map((item) => [item.id, item])), [people])
  const visibleItems = statusFilter ? items.filter((item) => item.statut === statusFilter) : items

  function saved() {
    setModalOpen(false)
    setLoading(true)
    setSuccess('Mise à jour de la délivrance enregistrée.')
    setRefresh((current) => current + 1)
  }

  return (
    <div className="page-content">
      <PageHeading
        action={<Button onClick={() => setModalOpen(true)}><i aria-hidden="true" className="bi bi-box-arrow-up-right me-2" />Enregistrer une remise</Button>}
        description="Enregistrez les remises, vérifiez l’identité du bénéficiaire et consultez l’historique de délivrance."
        title="Délivrance des cartes"
      />
      {success && <Alert dismissible onClose={() => setSuccess(null)} variant="success">{success}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-toolbar">
        <Form.Select aria-label="Filtrer les délivrances par statut" onChange={(event) => setStatusFilter(event.target.value)} style={{ maxWidth: 280 }} value={statusFilter}>
          <option value="">Tous les résultats</option>
          {Object.entries(deliveryStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Form.Select>
        <span className="small text-secondary">{visibleItems.length} remise(s)</span>
      </div>
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead><tr><th>Attribution / bénéficiaire</th><th>N° carte</th><th>Date</th><th>Identité vérifiée</th><th>Résultat</th><th>Observation</th></tr></thead>
          <tbody>
            {loading ? <tr><td className="table-state" colSpan={6}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
              : visibleItems.length === 0 ? <tr><td className="table-state" colSpan={6}>Aucune remise trouvée.</td></tr>
                : visibleItems.map((delivery) => {
                  const attribution = attributionById.get(delivery.attribution)
                  const person = attribution ? peopleById.get(attribution.personne) : undefined
                  return (
                    <tr key={delivery.id}>
                      <td><div className="table-primary-text">{attribution?.reference ?? `Attribution #${delivery.attribution}`}</div><div className="table-secondary-text">{person ? `${person.prenoms} ${person.nom}` : attribution ? `Personne #${attribution.personne}` : ''}</div></td>
                      <td>{attribution?.numero_carte || '—'}</td>
                      <td>{delivery.date_remise}</td>
                      <td>{delivery.beneficiaire_identifie ? 'Oui' : 'Non'}</td>
                      <td><Badge bg={delivery.statut === 'DELIVREE' ? 'success-subtle' : 'light'} text={delivery.statut === 'DELIVREE' ? 'success' : 'secondary'}>{deliveryStatusLabels[delivery.statut]}</Badge></td>
                      <td>{delivery.observation || '—'}</td>
                    </tr>
                  )
                })}
          </tbody>
        </Table>
      </div>
      <div className="reference-tab-heading mt-4">
        <h2>Cartes disponibles</h2>
        <p>Attributions dont le statut permet l’enregistrement d’une tentative de remise.</p>
      </div>
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead><tr><th>Référence</th><th>Bénéficiaire</th><th>Numéro de carte</th><th>Statut</th></tr></thead>
          <tbody>
            {attributions.filter((item) => ['PRODUITE', 'PRETE_DELIVRANCE'].includes(item.statut)).map((item) => (
              <tr key={item.id}>
                <td className="table-primary-text">{item.reference}</td>
                <td>{peopleById.get(item.personne) ? `${peopleById.get(item.personne)?.prenoms} ${peopleById.get(item.personne)?.nom}` : `Personne #${item.personne}`}</td>
                <td>{item.numero_carte || '—'}</td>
                <td>{attributionStatusLabels[item.statut]}</td>
              </tr>
            ))}
            {!loading && attributions.every((item) => !['PRODUITE', 'PRETE_DELIVRANCE'].includes(item.statut)) && <tr><td className="table-state" colSpan={4}>Aucune attribution prête à délivrer.</td></tr>}
          </tbody>
        </Table>
      </div>
      {modalOpen && <DeliveryModal attributions={attributions} existing={items} onHide={() => setModalOpen(false)} onSaved={saved} />}
    </div>
  )
}
