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
import {
  apiErrorMessage,
  fetchAll,
  type PageResult,
} from './api'
import {
  structureTypeLabels,
  type Appartenance,
  type Mandate,
  type MandateStatus,
  type Person,
  type Structure,
  type StructureType,
} from './types'

const pageSize = 25

type ModalCallbacks<T> = {
  item: T | null
  onHide: () => void
  onSaved: () => void
}

function StructureModal({
  item,
  onHide,
  onSaved,
  allStructures,
}: ModalCallbacks<Structure> & { allStructures: Structure[] }) {
  const [form, setForm] = useState({
    nom: item?.nom ?? '',
    code: item?.code ?? '',
    type_structure: item?.type_structure ?? ('DEPARTEMENT' as StructureType),
    structure_parente: item?.structure_parente ? String(item.structure_parente) : '',
    active: item?.active ?? true,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const { structure_parente, ...values } = form
      await apiRequest(
        item ? `/structures/${item.id}/` : '/structures/',
        {
          method: item ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...values,
            structure_parente: structure_parente ? Number(structure_parente) : null,
          }),
        },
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
          <Modal.Title>{item ? 'Modifier la structure' : 'Nouvelle structure'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="structure-nom">
            <Form.Label>Nom *</Form.Label>
            <Form.Control
              autoFocus
              maxLength={150}
              onChange={(event) => setForm({ ...form, nom: event.target.value })}
              required
              value={form.nom}
            />
          </Form.Group>
          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="structure-code">
                <Form.Label>Code unique *</Form.Label>
                <Form.Control
                  maxLength={50}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  required
                  value={form.code}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="structure-type">
                <Form.Label>Type *</Form.Label>
                <Form.Select
                  onChange={(event) =>
                    setForm({
                      ...form,
                      type_structure: event.target.value as StructureType,
                    })
                  }
                  value={form.type_structure}
                >
                  {Object.entries(structureTypeLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="structure-parent">
                <Form.Label>Structure parente</Form.Label>
                <Form.Select
                  onChange={(event) =>
                    setForm({ ...form, structure_parente: event.target.value })
                  }
                  value={form.structure_parente}
                >
                  <option value="">Aucune</option>
                  {allStructures
                    .filter((structure) => structure.id !== item?.id)
                    .map((structure) => (
                      <option key={structure.id} value={structure.id}>
                        {structure.nom} ({structure.code})
                      </option>
                    ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Check
                checked={form.active}
                id="structure-active"
                label="Structure active"
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
              />
            </div>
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

function StructuresPanel() {
  const [structures, setStructures] = useState<Structure[]>([])
  const [allStructures, setAllStructures] = useState<Structure[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [item, setItem] = useState<Structure | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page) })
    if (search) {
      params.set('recherche', search)
    }
    const query = params.size ? `?${params}` : ''
    Promise.all([
      apiRequest<PageResult<Structure>>(`/structures/${query}`),
      fetchAll<Structure>('/structures/'),
    ])
      .then(([response, all]) => {
        if (!response) throw new Error('Le serveur a renvoyé une réponse vide.')
        if (active) {
          setStructures(response.results)
          setAllStructures(all)
          setTotal(response.count)
          setError(null)
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(apiErrorMessage(loadError))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [page, search, refresh])

  function saved() {
    setModalOpen(false)
    setItem(null)
    setLoading(true)
    setSuccess('Structure enregistrée.')
    setRefresh((current) => current + 1)
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextSearch = searchInput.trim()
    if (nextSearch !== search || page !== 1) {
      setLoading(true)
      setPage(1)
      setSearch(nextSearch)
    }
  }

  return (
    <section>
      <div className="reference-toolbar">
        <Form className="reference-search" onSubmit={submitSearch} role="search">
          <i aria-hidden="true" className="bi bi-search" />
          <Form.Control
            aria-label="Rechercher une structure"
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Nom ou code de la structure…"
            value={searchInput}
          />
          <Button type="submit" variant="outline-primary">
            Rechercher
          </Button>
        </Form>
        <div className="d-flex align-items-center gap-3">
          <span className="text-secondary small">{total} structure(s)</span>
          <Button
            onClick={() => {
              setItem(null)
              setModalOpen(true)
            }}
            variant="primary"
          >
            <i aria-hidden="true" className="bi bi-plus-lg me-2" />
            Nouvelle structure
          </Button>
        </div>
      </div>
      {success && (
        <Alert dismissible onClose={() => setSuccess(null)} variant="success">
          {success}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Nom</th>
              <th>Code</th>
              <th>Type</th>
              <th>Structure parente</th>
              <th>Statut</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  <Spinner animation="border" size="sm" /> Chargement des structures…
                </td>
              </tr>
            ) : structures.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  Aucune structure enregistrée.
                </td>
              </tr>
            ) : (
              structures.map((structure) => (
                <tr key={structure.id}>
                  <td className="table-primary-text">{structure.nom}</td>
                  <td className="table-code">{structure.code}</td>
                  <td>{structureTypeLabels[structure.type_structure]}</td>
                  <td>
                    {allStructures.find((parent) => parent.id === structure.structure_parente)?.nom ??
                      '—'}
                  </td>
                  <td>
                    <Badge
                      bg={structure.active ? 'success-subtle' : 'light'}
                      className="status-pill"
                      text={structure.active ? 'success' : 'secondary'}
                    >
                      {structure.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="text-end">
                    <Button
                      aria-label={`Modifier ${structure.nom}`}
                      onClick={() => {
                        setItem(structure)
                        setModalOpen(true)
                      }}
                      size="sm"
                      variant="outline-secondary"
                    >
                      <i aria-hidden="true" className="bi bi-pencil" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </div>
      <PaginationControls
        onChange={(nextPage) => {
          setLoading(true)
          setPage(nextPage)
        }}
        page={page}
        pageSize={pageSize}
        total={total}
      />
      {modalOpen && (
        <StructureModal
          allStructures={allStructures}
          item={item}
          onHide={() => setModalOpen(false)}
          onSaved={saved}
        />
      )}
    </section>
  )
}

function AppartenanceModal({
  item,
  onHide,
  onSaved,
  people,
  structures,
}: ModalCallbacks<Appartenance> & {
  people: Person[]
  structures: Structure[]
}) {
  const [form, setForm] = useState({
    personne: item ? String(item.personne) : '',
    structure: item ? String(item.structure) : '',
    fonction: item?.fonction ?? '',
    date_debut: item?.date_debut ?? '',
    date_fin: item?.date_fin ?? '',
    active: item?.active ?? true,
    document_justificatif: item?.document_justificatif ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await apiRequest(
        item ? `/appartenances/${item.id}/` : '/appartenances/',
        {
          method: item ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...form,
            personne: Number(form.personne),
            structure: Number(form.structure),
            date_fin: form.date_fin || null,
          }),
        },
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
          <Modal.Title>{item ? 'Modifier l’appartenance' : 'Nouvelle appartenance'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <div className="row g-3">
            <div className="col-12">
              <Form.Group controlId="membership-person">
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
            <div className="col-12">
              <Form.Group controlId="membership-structure">
                <Form.Label>Structure *</Form.Label>
                <Form.Select
                  onChange={(event) => setForm({ ...form, structure: event.target.value })}
                  required
                  value={form.structure}
                >
                  <option value="">Sélectionner une structure</option>
                  {structures
                    .filter((structure) => structure.active)
                    .map((structure) => (
                      <option key={structure.id} value={structure.id}>
                        {structure.nom} · {structure.code}
                      </option>
                    ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="membership-fonction">
                <Form.Label>Fonction</Form.Label>
                <Form.Control
                  maxLength={150}
                  onChange={(event) => setForm({ ...form, fonction: event.target.value })}
                  value={form.fonction}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="membership-start">
                <Form.Label>Date de début *</Form.Label>
                <Form.Control
                  onChange={(event) => setForm({ ...form, date_debut: event.target.value })}
                  required
                  type="date"
                  value={form.date_debut}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="membership-end">
                <Form.Label>Date de fin</Form.Label>
                <Form.Control
                  min={form.date_debut || undefined}
                  onChange={(event) => setForm({ ...form, date_fin: event.target.value })}
                  type="date"
                  value={form.date_fin}
                />
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="membership-proof">
                <Form.Label>Référence du justificatif</Form.Label>
                <Form.Control
                  maxLength={500}
                  onChange={(event) =>
                    setForm({ ...form, document_justificatif: event.target.value })
                  }
                  value={form.document_justificatif}
                />
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Check
                checked={form.active}
                id="membership-active"
                label="Appartenance active"
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
              />
            </div>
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

function AppartenancesPanel() {
  const [memberships, setMemberships] = useState<Appartenance[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [structures, setStructures] = useState<Structure[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [item, setItem] = useState<Appartenance | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest<PageResult<Appartenance>>(`/appartenances/?page=${page}`),
      fetchAll<Person>('/personnes/'),
      fetchAll<Structure>('/structures/'),
    ])
      .then(([response, peopleData, structureData]) => {
        if (!response) {
          throw new Error('Le serveur a renvoyé une réponse vide.')
        }
        if (active) {
          setMemberships(response.results)
          setTotal(response.count)
          setPeople(peopleData)
          setStructures(structureData)
          setError(null)
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(apiErrorMessage(loadError))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [page, refresh])

  const peopleById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  )
  const structuresById = useMemo(
    () => new Map(structures.map((structure) => [structure.id, structure])),
    [structures],
  )

  function saved() {
    setModalOpen(false)
    setItem(null)
    setLoading(true)
    setRefresh((current) => current + 1)
  }

  return (
    <section>
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-toolbar">
        <span className="text-secondary small">{total} appartenance(s)</span>
        <Button
          onClick={() => {
            setItem(null)
            setModalOpen(true)
          }}
          variant="primary"
        >
          <i aria-hidden="true" className="bi bi-plus-lg me-2" />
          Nouvelle appartenance
        </Button>
      </div>
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Personne</th>
              <th>Structure</th>
              <th>Fonction</th>
              <th>Période</th>
              <th>Statut</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  <Spinner animation="border" size="sm" /> Chargement des appartenances…
                </td>
              </tr>
            ) : memberships.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  Aucune appartenance enregistrée.
                </td>
              </tr>
            ) : (
              memberships.map((membership) => {
                const person = peopleById.get(membership.personne)
                return (
                  <tr key={membership.id}>
                    <td className="table-primary-text">
                      {person ? `${person.prenoms} ${person.nom}` : `Personne #${membership.personne}`}
                    </td>
                    <td>{structuresById.get(membership.structure)?.nom ?? `Structure #${membership.structure}`}</td>
                    <td>{membership.fonction || '—'}</td>
                    <td>
                      {membership.date_debut}
                      {membership.date_fin ? ` – ${membership.date_fin}` : ' – En cours'}
                    </td>
                    <td>
                      <Badge bg={membership.active ? 'success-subtle' : 'light'} text={membership.active ? 'success' : 'secondary'}>
                        {membership.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="text-end">
                      <Button
                        aria-label="Modifier l’appartenance"
                        onClick={() => {
                          setItem(membership)
                          setModalOpen(true)
                        }}
                        size="sm"
                        variant="outline-secondary"
                      >
                        <i aria-hidden="true" className="bi bi-pencil" />
                      </Button>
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
      {modalOpen && (
        <AppartenanceModal
          item={item}
          onHide={() => setModalOpen(false)}
          onSaved={saved}
          people={people}
          structures={structures}
        />
      )}
    </section>
  )
}

function MandatModal({
  item,
  onHide,
  onSaved,
  people,
  structures,
}: ModalCallbacks<Mandate> & {
  people: Person[]
  structures: Structure[]
}) {
  const [form, setForm] = useState({
    personne: item ? String(item.personne) : '',
    organisation: item ? String(item.organisation) : '',
    fonction: item?.fonction ?? '',
    promotion: item?.promotion ?? '',
    date_debut: item?.date_debut ?? '',
    date_fin_prevue: item?.date_fin_prevue ?? '',
    date_fin_effective: item?.date_fin_effective ?? '',
    reference_nomination: item?.reference_nomination ?? '',
    document_justificatif: item?.document_justificatif ?? '',
    statut: item?.statut ?? ('PREVU' as MandateStatus),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await apiRequest(
        item ? `/mandats/${item.id}/` : '/mandats/',
        {
          method: item ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...form,
            personne: Number(form.personne),
            organisation: Number(form.organisation),
            date_fin_prevue: form.date_fin_prevue || null,
            date_fin_effective: form.date_fin_effective || null,
          }),
        },
      )
      onSaved()
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onHide={onHide} scrollable show>
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title>{item ? 'Modifier le mandat' : 'Nouveau mandat'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <div className="row g-3">
            <div className="col-12">
              <Form.Group controlId="mandate-person">
                <Form.Label>Titulaire *</Form.Label>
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
            <div className="col-12">
              <Form.Group controlId="mandate-org">
                <Form.Label>Organisation *</Form.Label>
                <Form.Select
                  onChange={(event) => setForm({ ...form, organisation: event.target.value })}
                  required
                  value={form.organisation}
                >
                  <option value="">Sélectionner une organisation</option>
                  {structures
                    .filter((structure) => structure.active)
                    .map((structure) => (
                      <option key={structure.id} value={structure.id}>
                        {structure.nom} · {structure.code}
                      </option>
                    ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="mandate-function">
                <Form.Label>Fonction *</Form.Label>
                <Form.Control
                  maxLength={150}
                  onChange={(event) => setForm({ ...form, fonction: event.target.value })}
                  required
                  value={form.fonction}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="mandate-promotion">
                <Form.Label>Promotion</Form.Label>
                <Form.Control
                  maxLength={100}
                  onChange={(event) => setForm({ ...form, promotion: event.target.value })}
                  value={form.promotion}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="mandate-start">
                <Form.Label>Date de début *</Form.Label>
                <Form.Control
                  onChange={(event) => setForm({ ...form, date_debut: event.target.value })}
                  required
                  type="date"
                  value={form.date_debut}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="mandate-end-planned">
                <Form.Label>Fin prévue</Form.Label>
                <Form.Control
                  min={form.date_debut || undefined}
                  onChange={(event) =>
                    setForm({ ...form, date_fin_prevue: event.target.value })
                  }
                  type="date"
                  value={form.date_fin_prevue}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="mandate-end-actual">
                <Form.Label>Fin effective</Form.Label>
                <Form.Control
                  min={form.date_debut || undefined}
                  onChange={(event) =>
                    setForm({ ...form, date_fin_effective: event.target.value })
                  }
                  type="date"
                  value={form.date_fin_effective}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="mandate-status">
                <Form.Label>Statut</Form.Label>
                <Form.Select
                  onChange={(event) =>
                    setForm({ ...form, statut: event.target.value as MandateStatus })
                  }
                  value={form.statut}
                >
                  <option value="PREVU">Prévu</option>
                  <option value="ACTIF">Actif</option>
                  <option value="TERMINE">Terminé</option>
                  <option value="INTERROMPU">Interrompu</option>
                  <option value="ANNULE">Annulé</option>
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="mandate-reference">
                <Form.Label>Référence de nomination</Form.Label>
                <Form.Control
                  maxLength={200}
                  onChange={(event) =>
                    setForm({ ...form, reference_nomination: event.target.value })
                  }
                  value={form.reference_nomination}
                />
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="mandate-proof">
                <Form.Label>Référence du justificatif</Form.Label>
                <Form.Control
                  maxLength={500}
                  onChange={(event) =>
                    setForm({ ...form, document_justificatif: event.target.value })
                  }
                  value={form.document_justificatif}
                />
              </Form.Group>
            </div>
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

function MandatsPanel() {
  const [mandates, setMandates] = useState<Mandate[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [structures, setStructures] = useState<Structure[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [item, setItem] = useState<Mandate | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest<PageResult<Mandate>>(`/mandats/?page=${page}`),
      fetchAll<Person>('/personnes/'),
      fetchAll<Structure>('/structures/'),
    ])
      .then(([response, peopleData, structureData]) => {
        if (!response) {
          throw new Error('Le serveur a renvoyé une réponse vide.')
        }
        if (active) {
          setMandates(response.results)
          setTotal(response.count)
          setPeople(peopleData)
          setStructures(structureData)
          setError(null)
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(apiErrorMessage(loadError))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [page, refresh])

  const peopleById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  )
  const structuresById = useMemo(
    () => new Map(structures.map((structure) => [structure.id, structure])),
    [structures],
  )

  function saved() {
    setModalOpen(false)
    setItem(null)
    setLoading(true)
    setRefresh((current) => current + 1)
  }

  return (
    <section>
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-toolbar">
        <span className="text-secondary small">{total} mandat(s)</span>
        <Button
          onClick={() => {
            setItem(null)
            setModalOpen(true)
          }}
          variant="primary"
        >
          <i aria-hidden="true" className="bi bi-plus-lg me-2" />
          Nouveau mandat
        </Button>
      </div>
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Titulaire</th>
              <th>Organisation</th>
              <th>Fonction</th>
              <th>Période</th>
              <th>Statut</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  <Spinner animation="border" size="sm" /> Chargement des mandats…
                </td>
              </tr>
            ) : mandates.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  Aucun mandat enregistré.
                </td>
              </tr>
            ) : (
              mandates.map((mandate) => {
                const person = peopleById.get(mandate.personne)
                return (
                  <tr key={mandate.id}>
                    <td className="table-primary-text">
                      {person ? `${person.prenoms} ${person.nom}` : `Personne #${mandate.personne}`}
                    </td>
                    <td>{structuresById.get(mandate.organisation)?.nom ?? `Structure #${mandate.organisation}`}</td>
                    <td>{mandate.fonction}</td>
                    <td>
                      {mandate.date_debut}
                      {mandate.date_fin_prevue ? ` – ${mandate.date_fin_prevue}` : ' – En cours'}
                    </td>
                    <td>
                      <Badge bg="light" text="dark">
                        {{
                          PREVU: 'Prévu',
                          ACTIF: 'Actif',
                          TERMINE: 'Terminé',
                          INTERROMPU: 'Interrompu',
                          ANNULE: 'Annulé',
                        }[mandate.statut]}
                      </Badge>
                    </td>
                    <td className="text-end">
                      <Button
                        aria-label="Modifier le mandat"
                        onClick={() => {
                          setItem(mandate)
                          setModalOpen(true)
                        }}
                        size="sm"
                        variant="outline-secondary"
                      >
                        <i aria-hidden="true" className="bi bi-pencil" />
                      </Button>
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
      {modalOpen && (
        <MandatModal
          item={item}
          onHide={() => setModalOpen(false)}
          onSaved={saved}
          people={people}
          structures={structures}
        />
      )}
    </section>
  )
}

export function StructuresPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('onglet') ?? 'structures'

  function selectTab(tab: string) {
    setSearchParams(tab === 'structures' ? {} : { onglet: tab })
  }

  return (
    <div className="page-content">
      <PageHeading
        description="Organisations, structures académiques et administratives, appartenances et mandats."
        title="Structures et appartenances"
      />
      <Nav
        activeKey={activeTab}
        className="reference-tabs"
        onSelect={(key) => key && selectTab(key)}
        variant="tabs"
      >
        <Nav.Item>
          <Nav.Link eventKey="structures">Structures</Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="appartenances">Appartenances</Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="mandats">Mandats</Nav.Link>
        </Nav.Item>
      </Nav>
      <div className="reference-tab-content">
        {activeTab === 'appartenances' ? (
          <>
            <div className="reference-tab-heading">
              <div>
                <h2>Appartenances</h2>
                <p>Suivi des liens entre les personnes et les structures de l’INSTA.</p>
              </div>
            </div>
            <AppartenancesPanel />
          </>
        ) : activeTab === 'mandats' ? (
          <>
            <div className="reference-tab-heading">
              <div>
                <h2>Mandats</h2>
                <p>Fonctions représentatives et périodes de mandat historisées.</p>
              </div>
            </div>
            <MandatsPanel />
          </>
        ) : (
          <>
            <div className="reference-tab-heading">
              <div>
                <h2>Structures</h2>
                <p>Référentiel des écoles, départements, services et organisations.</p>
              </div>
            </div>
            <StructuresPanel />
          </>
        )}
      </div>
    </div>
  )
}
