import { useEffect, useState, type FormEvent } from 'react'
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
import { apiErrorMessage, mediaUrl, type PageResult } from './api'
import {
  personStatusLabels,
  type Person,
  type PersonIdentifier,
  type PersonStatus,
} from './types'

const pageSize = 25
const today = new Date().toISOString().slice(0, 10)

const emptyPerson = {
  nom: '',
  prenoms: '',
  sexe: '' as Person['sexe'],
  date_naissance: '',
  lieu_naissance: '',
  ville_residence: '',
  nationalite: '',
  telephone: '',
  email: '',
  statut: 'A_VERIFIER' as PersonStatus,
  identifiants: [] as PersonIdentifier[],
}

function PersonneModal({
  person,
  onHide,
  onSaved,
}: {
  person: Person | null
  onHide: () => void
  onSaved: (person: Person) => void
}) {
  const [form, setForm] = useState(() => ({
    ...emptyPerson,
    ...(person
      ? {
          nom: person.nom,
          prenoms: person.prenoms,
          sexe: person.sexe,
          date_naissance: person.date_naissance ?? '',
          lieu_naissance: person.lieu_naissance,
          ville_residence: person.ville_residence,
          nationalite: person.nationalite,
          telephone: person.telephone,
          email: person.email,
          statut: person.statut,
          identifiants: person.identifiants.map(({ type_identifiant, valeur }) => ({
            type_identifiant,
            valeur,
          })),
        }
      : {}),
  }))
  const [photo, setPhoto] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function updateIdentifier(
    index: number,
    key: keyof PersonIdentifier,
    value: string,
  ) {
    const identifiers = form.identifiants.map((identifier, itemIndex) =>
      itemIndex === index ? { ...identifier, [key]: value } : identifier,
    )
    update('identifiants', identifiers)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload = {
        ...form,
        date_naissance: form.date_naissance || null,
        identifiants: form.identifiants.filter((item) => item.valeur.trim()),
      }
      const endpoint = person ? `/personnes/${person.id}/` : '/personnes/'
      let savedPerson = await apiRequest<Person>(endpoint, {
        method: person ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      })
      if (!savedPerson) {
        throw new Error('Le serveur n’a pas renvoyé la fiche créée.')
      }

      if (photo) {
        const formData = new FormData()
        formData.set('photographie', photo)
        const savedWithPhoto = await apiRequest<Person>(
          `/personnes/${savedPerson.id}/`,
          { method: 'PATCH', body: formData },
        )
        if (!savedWithPhoto) {
          throw new Error('Le serveur n’a pas confirmé le chargement de la photo.')
        }
        savedPerson = savedWithPhoto
      }

      onSaved(savedPerson)
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onHide={onHide} scrollable show size="lg">
      <Form onSubmit={handleSubmit}>
        <Modal.Header closeButton>
          <Modal.Title>{person ? 'Modifier la personne' : 'Nouvelle personne'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          {person && person.doublons_potentiels.length > 0 && (
            <Alert variant="warning">
              Correspondances potentielles : {person.doublons_potentiels.join(', ')}.
              Vérifiez le dossier avant de l’enregistrer.
            </Alert>
          )}

          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="person-nom">
                <Form.Label>Nom *</Form.Label>
                <Form.Control
                  autoFocus
                  maxLength={150}
                  onChange={(event) => update('nom', event.target.value)}
                  required
                  value={form.nom}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="person-prenoms">
                <Form.Label>Prénom(s) *</Form.Label>
                <Form.Control
                  maxLength={200}
                  onChange={(event) => update('prenoms', event.target.value)}
                  required
                  value={form.prenoms}
                />
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="person-sexe">
                <Form.Label>Sexe</Form.Label>
                <Form.Select
                  onChange={(event) => update('sexe', event.target.value as Person['sexe'])}
                  value={form.sexe}
                >
                  <option value="">Non renseigné</option>
                  <option value="FEMME">Femme</option>
                  <option value="HOMME">Homme</option>
                  <option value="AUTRE">Autre</option>
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="person-date-naissance">
                <Form.Label>Date de naissance</Form.Label>
                <Form.Control
                  max={today}
                  onChange={(event) => update('date_naissance', event.target.value)}
                  type="date"
                  value={form.date_naissance}
                />
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="person-statut">
                <Form.Label>Statut</Form.Label>
                <Form.Select
                  onChange={(event) =>
                    update('statut', event.target.value as PersonStatus)
                  }
                  value={form.statut}
                >
                  {Object.entries(personStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="person-lieu-naissance">
                <Form.Label>Lieu de naissance</Form.Label>
                <Form.Control
                  maxLength={150}
                  onChange={(event) => update('lieu_naissance', event.target.value)}
                  value={form.lieu_naissance}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="person-ville-residence">
                <Form.Label>Ville de résidence</Form.Label>
                <Form.Control
                  maxLength={150}
                  onChange={(event) => update('ville_residence', event.target.value)}
                  value={form.ville_residence}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="person-nationalite">
                <Form.Label>Nationalité</Form.Label>
                <Form.Control
                  maxLength={100}
                  onChange={(event) => update('nationalite', event.target.value)}
                  value={form.nationalite}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="person-telephone">
                <Form.Label>Téléphone</Form.Label>
                <Form.Control
                  maxLength={30}
                  onChange={(event) => update('telephone', event.target.value)}
                  type="tel"
                  value={form.telephone}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="person-email">
                <Form.Label>E-mail</Form.Label>
                <Form.Control
                  onChange={(event) => update('email', event.target.value)}
                  type="email"
                  value={form.email}
                />
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="person-photo">
                <Form.Label>Photographie (JPEG ou PNG)</Form.Label>
                {person?.photographie && (
                  <div className="person-photo-preview">
                    <img alt={`Photo de ${person.prenoms} ${person.nom}`} src={mediaUrl(person.photographie) ?? ''} />
                    <span>Photographie actuelle</span>
                  </div>
                )}
                <Form.Control
                  accept="image/jpeg,image/png"
                  onChange={(event) => {
                    if (event.target instanceof HTMLInputElement) {
                      setPhoto(event.target.files?.[0] ?? null)
                    }
                  }}
                  type="file"
                />
              </Form.Group>
            </div>
          </div>

          <div className="reference-subsection">
            <div className="d-flex align-items-center justify-content-between gap-2">
              <div>
                <h3>Identifiants métier</h3>
                <p>Matricules et autres références de la personne.</p>
              </div>
              <Button
                onClick={() =>
                  update('identifiants', [
                    ...form.identifiants,
                    { type_identifiant: 'MATRICULE_ETUDIANT', valeur: '' },
                  ])
                }
                size="sm"
                variant="outline-primary"
              >
                <i aria-hidden="true" className="bi bi-plus-lg me-1" />
                Ajouter
              </Button>
            </div>
            {form.identifiants.map((identifier, index) => (
              <div className="row g-2 align-items-end mt-1" key={index}>
                <div className="col-md-5">
                  <Form.Label htmlFor={`person-identifier-type-${index}`}>
                    Type d’identifiant
                  </Form.Label>
                  <Form.Select
                    id={`person-identifier-type-${index}`}
                    onChange={(event) =>
                      updateIdentifier(index, 'type_identifiant', event.target.value)
                    }
                    value={identifier.type_identifiant}
                  >
                    <option value="MATRICULE_ETUDIANT">Matricule étudiant</option>
                    <option value="MATRICULE_PROFESSIONNEL">Matricule professionnel</option>
                    <option value="IDENTIFIANT_EXTERNE">Identifiant externe</option>
                  </Form.Select>
                </div>
                <div className="col">
                  <Form.Label htmlFor={`person-identifier-value-${index}`}>
                    Valeur
                  </Form.Label>
                  <Form.Control
                    id={`person-identifier-value-${index}`}
                    maxLength={100}
                    onChange={(event) =>
                      updateIdentifier(index, 'valeur', event.target.value)
                    }
                    value={identifier.valeur}
                  />
                </div>
                <div className="col-auto">
                  <Button
                    aria-label="Retirer cet identifiant"
                    onClick={() =>
                      update(
                        'identifiants',
                        form.identifiants.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                    variant="outline-danger"
                  >
                    <i aria-hidden="true" className="bi bi-trash" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">
            Annuler
          </Button>
          <Button disabled={saving} type="submit" variant="primary">
            {saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer la fiche'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

export function PersonnesPage() {
  const [people, setPeople] = useState<Person[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [queryInput, setQueryInput] = useState('')
  const [search, setSearch] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Person | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page) })
    if (search) {
      params.set('recherche', search)
    }
    apiRequest<PageResult<Person>>(`/personnes/?${params}`)
      .then((response) => {
        if (!response) {
          throw new Error('Le serveur a renvoyé une réponse vide.')
        }
        if (active) {
          setPeople(response.results)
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

  function openCreateModal() {
    setEditing(null)
    setModalOpen(true)
  }

  function handleSaved(person: Person) {
    setModalOpen(false)
    setEditing(null)
    setSuccess(
      person.doublons_potentiels.length
        ? `Fiche enregistrée. Correspondances possibles : ${person.doublons_potentiels.join(', ')}.`
        : 'Fiche enregistrée avec succès.',
    )
    setLoading(true)
    setPage(1)
    setRefresh((value) => value + 1)
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSuccess(null)
    const nextSearch = queryInput.trim()
    if (nextSearch !== search || page !== 1) {
      setLoading(true)
      setPage(1)
      setSearch(nextSearch)
    }
  }

  return (
    <div className="page-content">
      <PageHeading
        action={
          <Button onClick={openCreateModal} variant="primary">
            <i aria-hidden="true" className="bi bi-person-plus me-2" />
            Nouvelle personne
          </Button>
        }
        description="Fiches personnelles uniques, identifiants métier et historique des personnes."
        title="Personnes"
      />

      <Alert variant="info">
        Pour une campagne, les étudiants remplissent le formulaire de collecte :
        leur demande est liée à une fiche personne, créée automatiquement si
        nécessaire. Utilisez cette page pour rechercher, corriger ou créer une
        fiche hors campagne.
      </Alert>
      {success && (
        <Alert dismissible onClose={() => setSuccess(null)} variant="success">
          {success}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="reference-toolbar">
        <Form className="reference-search" onSubmit={submitSearch} role="search">
          <i aria-hidden="true" className="bi bi-search" />
          <Form.Control
            aria-label="Rechercher une personne"
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Nom, matricule, téléphone ou identifiant…"
            value={queryInput}
          />
          <Button type="submit" variant="outline-primary">
            Rechercher
          </Button>
        </Form>
        <span className="text-secondary small">{total} personne(s)</span>
      </div>

      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Personne</th>
              <th>Identifiant interne</th>
              <th>Matricule(s)</th>
              <th>Contact</th>
              <th>Statut</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  <Spinner animation="border" size="sm" /> Chargement des personnes…
                </td>
              </tr>
            ) : people.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={6}>
                  {search
                    ? 'Aucune personne ne correspond à cette recherche.'
                    : 'Aucune personne enregistrée.'}
                </td>
              </tr>
            ) : (
              people.map((person) => (
                <tr key={person.id}>
                  <td>
                    <div className="person-cell">
                      {person.photographie ? (
                        <img
                          alt=""
                          className="person-avatar"
                          src={mediaUrl(person.photographie) ?? ''}
                        />
                      ) : (
                        <div aria-hidden="true" className="person-avatar person-avatar-empty">
                          <i className="bi bi-person" />
                        </div>
                      )}
                      <div>
                        <div className="table-primary-text">
                          {person.prenoms} {person.nom}
                        </div>
                        {person.email && (
                          <div className="table-secondary-text">{person.email}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="table-code">{person.identifiant_interne}</td>
                  <td>
                    {person.identifiants.length
                      ? person.identifiants
                          .map((identifier) => identifier.valeur)
                          .join(', ')
                      : '—'}
                  </td>
                  <td>{person.telephone || '—'}</td>
                  <td>
                    <Badge bg="light" className={`status-pill status-${person.statut.toLowerCase()}`} text="dark">
                      {personStatusLabels[person.statut]}
                    </Badge>
                    {person.doublons_potentiels.length > 0 && (
                      <span className="duplicate-indicator" title="Correspondance possible">
                        <i aria-hidden="true" className="bi bi-exclamation-circle-fill" />
                        <span className="visually-hidden">Correspondance possible</span>
                      </span>
                    )}
                  </td>
                  <td className="text-end">
                    <Button
                      aria-label={`Modifier ${person.prenoms} ${person.nom}`}
                      onClick={() => {
                        setEditing(person)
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
        <PersonneModal
          key={editing?.id ?? 'nouvelle-personne'}
          onHide={() => setModalOpen(false)}
          onSaved={handleSaved}
          person={editing}
        />
      )}
    </div>
  )
}
