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
import { apiErrorMessage, type PageResult } from './api'
import {
  cardFieldTypeLabels,
  type CardField,
  type CardFieldType,
  type CardType,
} from './types'

const pageSize = 25

function createField(order: number): CardField {
  return {
    libelle: '',
    code: '',
    type_champ: 'TEXTE',
    obligatoire: false,
    valeur_defaut: '',
    longueur_maximale: null,
    ordre_affichage: order,
    visible_export: true,
    options: [],
    actif: true,
  }
}

function TypeCarteModal({
  item,
  onHide,
  onSaved,
}: {
  item: CardType | null
  onHide: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    nom: item?.nom ?? '',
    code: item?.code ?? '',
    description: item?.description ?? '',
    photographie_obligatoire: item?.photographie_obligatoire ?? false,
    documents_obligatoires: item?.documents_obligatoires ?? false,
    duree_validite_jours: item?.duree_validite_jours
      ? String(item.duree_validite_jours)
      : '',
    actif: item?.actif ?? true,
  })
  const [fields, setFields] = useState<CardField[]>(
    () => item?.champs.map((field) => ({ ...field })) ?? [],
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function updateField<K extends keyof CardField>(
    index: number,
    key: K,
    value: CardField[K],
  ) {
    setFields((current) =>
      current.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, [key]: value } : field,
      ),
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await apiRequest(
        item ? `/types-cartes/${item.id}/` : '/types-cartes/',
        {
          method: item ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...form,
            duree_validite_jours: form.duree_validite_jours
              ? Number(form.duree_validite_jours)
              : null,
            champs: fields.map(({ id: _id, ...field }) => field),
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
    <Modal onHide={onHide} scrollable show size="xl">
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title>{item ? 'Modifier le type de carte' : 'Nouveau type de carte'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <div className="row g-3">
            <div className="col-md-6">
              <Form.Group controlId="card-type-name">
                <Form.Label>Nom *</Form.Label>
                <Form.Control
                  autoFocus
                  maxLength={150}
                  onChange={(event) => setForm({ ...form, nom: event.target.value })}
                  required
                  value={form.nom}
                />
              </Form.Group>
            </div>
            <div className="col-md-6">
              <Form.Group controlId="card-type-code">
                <Form.Label>Code unique *</Form.Label>
                <Form.Control
                  maxLength={50}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="CARTE_ETUDIANTE"
                  required
                  value={form.code}
                />
                <Form.Text>Utilisez un identifiant sans espace, par exemple CARTE_ETUDIANTE.</Form.Text>
              </Form.Group>
            </div>
            <div className="col-12">
              <Form.Group controlId="card-type-description">
                <Form.Label>Description</Form.Label>
                <Form.Control
                  as="textarea"
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  rows={2}
                  value={form.description}
                />
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="card-type-validity">
                <Form.Label>Validité (jours)</Form.Label>
                <Form.Control
                  min={1}
                  onChange={(event) =>
                    setForm({ ...form, duree_validite_jours: event.target.value })
                  }
                  type="number"
                  value={form.duree_validite_jours}
                />
              </Form.Group>
            </div>
            <div className="col-md-8 d-flex flex-wrap align-items-end gap-3 pb-2">
              <Form.Check
                checked={form.photographie_obligatoire}
                id="card-photo-required"
                label="Photographie obligatoire"
                onChange={(event) =>
                  setForm({ ...form, photographie_obligatoire: event.target.checked })
                }
              />
              <Form.Check
                checked={form.documents_obligatoires}
                id="card-documents-required"
                label="Documents justificatifs obligatoires"
                onChange={(event) =>
                  setForm({ ...form, documents_obligatoires: event.target.checked })
                }
              />
              <Form.Check
                checked={form.actif}
                id="card-type-active"
                label="Type actif"
                onChange={(event) => setForm({ ...form, actif: event.target.checked })}
              />
            </div>
          </div>

          <div className="reference-subsection">
            <div className="d-flex align-items-center justify-content-between gap-2">
              <div>
                <h3>Champs spécifiques</h3>
                <p>Les champs actifs seront disponibles pour ce type de carte.</p>
              </div>
              <Button
                onClick={() => setFields((current) => [...current, createField(current.length + 1)])}
                size="sm"
                variant="outline-primary"
              >
                <i aria-hidden="true" className="bi bi-plus-lg me-1" />
                Ajouter un champ
              </Button>
            </div>
            {fields.length === 0 && (
              <div className="empty-inline-state">
                Aucun champ spécifique défini pour ce type.
              </div>
            )}
            {fields.map((field, index) => (
              <div className="dynamic-field-card" key={field.id ?? `field-${index}`}>
                <div className="dynamic-field-heading">
                  <span>Champ {index + 1}</span>
                  <Button
                    aria-label={`Retirer le champ ${index + 1}`}
                    onClick={() =>
                      setFields((current) =>
                        current.filter((_, fieldIndex) => fieldIndex !== index),
                      )
                    }
                    size="sm"
                    variant="outline-danger"
                  >
                    <i aria-hidden="true" className="bi bi-trash" />
                  </Button>
                </div>
                <div className="row g-3">
                  <div className="col-md-4">
                    <Form.Group controlId={`field-label-${index}`}>
                      <Form.Label>Libellé *</Form.Label>
                      <Form.Control
                        maxLength={150}
                        onChange={(event) =>
                          updateField(index, 'libelle', event.target.value)
                        }
                        required
                        value={field.libelle}
                      />
                    </Form.Group>
                  </div>
                  <div className="col-md-4">
                    <Form.Group controlId={`field-code-${index}`}>
                      <Form.Label>Code technique *</Form.Label>
                      <Form.Control
                        maxLength={100}
                        onChange={(event) => updateField(index, 'code', event.target.value)}
                        placeholder="matricule"
                        required
                        value={field.code}
                      />
                    </Form.Group>
                  </div>
                  <div className="col-md-4">
                    <Form.Group controlId={`field-type-${index}`}>
                      <Form.Label>Type *</Form.Label>
                      <Form.Select
                        onChange={(event) =>
                          updateField(index, 'type_champ', event.target.value as CardFieldType)
                        }
                        value={field.type_champ}
                      >
                        {Object.entries(cardFieldTypeLabels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>
                  </div>
                  {field.type_champ === 'LISTE' && (
                    <div className="col-12">
                      <Form.Group controlId={`field-options-${index}`}>
                        <Form.Label>Options (séparées par des virgules) *</Form.Label>
                        <Form.Control
                          onChange={(event) =>
                            updateField(
                              index,
                              'options',
                              event.target.value
                                .split(',')
                                .map((option) => option.trim())
                                .filter(Boolean),
                            )
                          }
                          placeholder="1re année, 2e année, 3e année"
                          required
                          value={field.options.join(', ')}
                        />
                      </Form.Group>
                    </div>
                  )}
                  <div className="col-md-4">
                    <Form.Group controlId={`field-default-${index}`}>
                      <Form.Label>Valeur par défaut</Form.Label>
                      <Form.Control
                        maxLength={500}
                        onChange={(event) =>
                          updateField(index, 'valeur_defaut', event.target.value)
                        }
                        value={field.valeur_defaut}
                      />
                    </Form.Group>
                  </div>
                  <div className="col-md-4">
                    <Form.Group controlId={`field-length-${index}`}>
                      <Form.Label>Longueur maximale</Form.Label>
                      <Form.Control
                        min={1}
                        onChange={(event) =>
                          updateField(
                            index,
                            'longueur_maximale',
                            event.target.value ? Number(event.target.value) : null,
                          )
                        }
                        type="number"
                        value={field.longueur_maximale ?? ''}
                      />
                    </Form.Group>
                  </div>
                  <div className="col-md-4">
                    <Form.Group controlId={`field-order-${index}`}>
                      <Form.Label>Ordre d’affichage</Form.Label>
                      <Form.Control
                        min={0}
                        onChange={(event) =>
                          updateField(index, 'ordre_affichage', Number(event.target.value))
                        }
                        type="number"
                        value={field.ordre_affichage}
                      />
                    </Form.Group>
                  </div>
                  <div className="col-12 d-flex flex-wrap gap-3">
                    <Form.Check
                      checked={field.obligatoire}
                      id={`field-required-${index}`}
                      label="Obligatoire"
                      onChange={(event) =>
                        updateField(index, 'obligatoire', event.target.checked)
                      }
                    />
                    <Form.Check
                      checked={field.visible_export}
                      id={`field-export-${index}`}
                      label="Inclure dans les exports"
                      onChange={(event) =>
                        updateField(index, 'visible_export', event.target.checked)
                      }
                    />
                    <Form.Check
                      checked={field.actif}
                      id={`field-active-${index}`}
                      label="Champ actif"
                      onChange={(event) => updateField(index, 'actif', event.target.checked)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">
            Annuler
          </Button>
          <Button disabled={saving} type="submit">
            {saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer le type'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

export function TypesCartesPage() {
  const [items, setItems] = useState<CardType[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [activeOnly, setActiveOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [item, setItem] = useState<CardType | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page) })
    if (search) params.set('recherche', search)
    if (activeOnly) params.set('actifs', 'true')

    apiRequest<PageResult<CardType>>(`/types-cartes/?${params}`)
      .then((response) => {
        if (!response) {
          throw new Error('Le serveur a renvoyé une réponse vide.')
        }
        if (active) {
          setItems(response.results)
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
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, search, activeOnly, refresh])

  function saved() {
    setModalOpen(false)
    setItem(null)
    setLoading(true)
    setSuccess('Type de carte et champs spécifiques enregistrés.')
    setPage(1)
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
    <div className="page-content">
      <PageHeading
        action={
          <Button
            onClick={() => {
              setItem(null)
              setModalOpen(true)
            }}
            variant="primary"
          >
            <i aria-hidden="true" className="bi bi-plus-lg me-2" />
            Nouveau type
          </Button>
        }
        description="Configurez les catégories de cartes, leurs règles et leurs champs spécifiques."
        title="Types de cartes"
      />
      {success && (
        <Alert dismissible onClose={() => setSuccess(null)} variant="success">
          {success}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="reference-toolbar card-types-toolbar">
        <Form className="reference-search" onSubmit={submitSearch} role="search">
          <i aria-hidden="true" className="bi bi-search" />
          <Form.Control
            aria-label="Rechercher un type de carte"
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Nom, code ou description…"
            value={searchInput}
          />
          <Button type="submit" variant="outline-primary">
            Rechercher
          </Button>
        </Form>
        <Form.Check
          checked={activeOnly}
          id="only-active-card-types"
          label="Actifs uniquement"
          onChange={(event) => {
            setLoading(true)
            setPage(1)
            setActiveOnly(event.target.checked)
          }}
        />
      </div>

      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Type de carte</th>
              <th>Code</th>
              <th>Champs</th>
              <th>Validité</th>
              <th>Photo / justificatifs</th>
              <th>Statut</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={7}>
                  <Spinner animation="border" size="sm" /> Chargement des types de cartes…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={7}>
                  Aucun type de carte ne correspond aux critères.
                </td>
              </tr>
            ) : (
              items.map((cardType) => (
                <tr key={cardType.id}>
                  <td>
                    <div className="table-primary-text">{cardType.nom}</div>
                    {cardType.description && (
                      <div className="table-secondary-text">
                        {cardType.description.slice(0, 100)}
                      </div>
                    )}
                  </td>
                  <td className="table-code">{cardType.code}</td>
                  <td>{cardType.champs.length}</td>
                  <td>
                    {cardType.duree_validite_jours
                      ? `${cardType.duree_validite_jours} jours`
                      : 'Non limitée'}
                  </td>
                  <td>
                    {[
                      cardType.photographie_obligatoire ? 'Photo' : null,
                      cardType.documents_obligatoires ? 'Justificatifs' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Aucun requis'}
                  </td>
                  <td>
                    <Badge
                      bg={cardType.actif ? 'success-subtle' : 'light'}
                      className="status-pill"
                      text={cardType.actif ? 'success' : 'secondary'}
                    >
                      {cardType.actif ? 'Actif' : 'Inactif'}
                    </Badge>
                  </td>
                  <td className="text-end">
                    <Button
                      aria-label={`Modifier ${cardType.nom}`}
                      onClick={() => {
                        setItem(cardType)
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
        <TypeCarteModal
          item={item}
          onHide={() => setModalOpen(false)}
          onSaved={saved}
        />
      )}
    </div>
  )
}
