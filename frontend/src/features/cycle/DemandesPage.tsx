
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

const requestStatuses = Object.keys(
  requestStatusLabels,
) as CardRequestStatus[]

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

type StructureOption = {
  id: number
  nom: string
  code: string
  structure_parente?: number | null
  active?: boolean
}

type RequestFormProps = {
  request?: CardRequest
  people: PersonOption[]
  structures: StructureOption[]
  cardTypes: CampaignCardType[]
  campaigns: Campaign[]
  onHide: () => void
  onSaved: (request: CardRequest, documents: File[]) => Promise<void>
  onPersonCreated: (person: PersonOption) => void
}

type PersonForm = {
  nom: string
  prenoms: string
  sexe: string
  date_naissance: string
  lieu_naissance: string
  ville_residence: string
  nationalite: string
  telephone: string
  email: string
}

const emptyPerson: PersonForm = {
  nom: '',
  prenoms: '',
  sexe: '',
  date_naissance: '',
  lieu_naissance: '',
  ville_residence: '',
  nationalite: 'Tchadienne',
  telephone: '',
  email: '',
}

function RequestModal({
  request: editingRequest,
  people,
  structures,
  cardTypes,
  campaigns,
  onHide,
  onSaved,
  onPersonCreated,
}: RequestFormProps) {
  const [form, setForm] = useState({
    personne: editingRequest ? String(editingRequest.personne) : '',
    campagne: editingRequest?.campagne
      ? String(editingRequest.campagne)
      : '',
    origine: editingRequest?.origine ?? 'CAMPAGNE',
    motif: editingRequest?.motif ?? 'PREMIERE_DELIVRANCE',
    informations_specifiques: Object.fromEntries(
      Object.entries(
        editingRequest?.informations_specifiques ?? {},
      ).map(([key, value]) => [key, String(value ?? '')]),
    ) as Record<string, string>,
  })

  const [personForm, setPersonForm] = useState<PersonForm>(emptyPerson)
  const [documents, setDocuments] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [creatingPerson, setCreatingPerson] = useState(false)
  const [showPersonForm, setShowPersonForm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedCampaign = campaigns.find(
    (campaign) => campaign.id === Number(form.campagne),
  )

  const selectedType = cardTypes.find(
    (type) => type.id === selectedCampaign?.type_carte,
  )

  const authorizedStructures = useMemo(() => {
    if (!selectedCampaign) return []

    const allowedIds = selectedCampaign.elements_structure_autorises ?? []

    return structures.filter(
      (structure) =>
        structure.active !== false &&
        allowedIds.includes(structure.id),
    )
  }, [selectedCampaign, structures])

  const activeFields = useMemo(
    () =>
      [...(selectedType?.champs ?? [])]
        .filter((field) => field.actif)
        .sort((a, b) => a.ordre_affichage - b.ordre_affichage),
    [selectedType],
  )

  function updateSpecific(code: string, value: string) {
    setForm((current) => ({
      ...current,
      informations_specifiques: {
        ...current.informations_specifiques,
        [code]: value,
      },
    }))
  }

  function changeCampaign(value: string) {
    const campaign = campaigns.find(
      (item) => item.id === Number(value),
    )

    const type = cardTypes.find(
      (item) => item.id === campaign?.type_carte,
    )

    const defaults = Object.fromEntries(
      (type?.champs ?? [])
        .filter((field) => field.actif)
        .map((field) => [
          field.code,
          field.valeur_defaut ?? '',
        ]),
    )

    setForm((current) => ({
      ...current,
      campagne: value,
      informations_specifiques: defaults,
    }))
  }

  function convertValue(type: string, value: string): unknown {
    if (value === '') return ''

    if (['NOMBRE', 'NOMBRE_DECIMAL', 'STRUCTURE'].includes(type)) {
      return Number(value)
    }

    if (type === 'BOOLEEN') {
      return value === 'true'
    }

    if (type === 'CHOIX_MULTIPLE') {
      return value.split(',').filter(Boolean)
    }

    return value
  }

  async function createPerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreatingPerson(true)
    setError(null)

    try {
      const created = requireData(
        await apiRequest<PersonOption>('/personnes/', {
          method: 'POST',
          body: JSON.stringify({
            nom: personForm.nom.trim(),
            prenoms: personForm.prenoms.trim(),
            sexe: personForm.sexe || '',
            date_naissance: personForm.date_naissance || null,
            lieu_naissance: personForm.lieu_naissance,
            ville_residence: personForm.ville_residence,
            nationalite: personForm.nationalite,
            telephone: personForm.telephone,
            email: personForm.email,
          }),
        }),
      )

      onPersonCreated(created)

      setForm((current) => ({
        ...current,
        personne: String(created.id),
      }))

      setPersonForm(emptyPerson)
      setShowPersonForm(false)
    } catch (createError) {
      setError(apiErrorMessage(createError))
    } finally {
      setCreatingPerson(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!form.campagne || !selectedCampaign || !selectedType) {
      setError('Sélectionnez une campagne valide.')
      return
    }

    if (!form.personne) {
      setError('Sélectionnez une personne.')
      return
    }

    const invalidFile = documents.find(
      (file) =>
        file.size > 10 * 1024 * 1024 ||
        !/\.(pdf|jpe?g|png)$/i.test(file.name),
    )

    if (invalidFile) {
      setError(
        `${invalidFile.name} dépasse 10 Mo ou n'est pas un PDF, JPEG ou PNG.`,
      )
      return
    }

    if (
      selectedType.documents_obligatoires &&
      documents.length === 0 &&
      !editingRequest
    ) {
      setError(
        'Ajoutez au moins un document justificatif pour ce type de carte.',
      )
      return
    }

    for (const field of activeFields) {
      const value = form.informations_specifiques[field.code]

      if (
        field.obligatoire &&
        (value === undefined || value === '')
      ) {
        setError(`Le champ « ${field.libelle} » est obligatoire.`)
        return
      }
    }

    setSaving(true)

    try {
      const informationsSpecifiques = Object.fromEntries(
        Object.entries(form.informations_specifiques).map(
          ([code, value]) => {
            const field = activeFields.find(
              (item) => item.code === code,
            )

            return [
              code,
              convertValue(field?.type_champ ?? '', value),
            ]
          },
        ),
      )

      const savedRequest = requireData(
        await apiRequest<CardRequest>(
          editingRequest
            ? `/demandes-cartes/${editingRequest.id}/`
            : '/demandes-cartes/',
          {
            method: editingRequest ? 'PATCH' : 'POST',
            body: JSON.stringify({
              personne: Number(form.personne),
              type_carte: selectedCampaign.type_carte,
              campagne: selectedCampaign.id,
              origine: form.origine,
              motif: form.motif,
              statut: editingRequest
                ? 'EN_ATTENTE_CONTROLE'
                : 'SOUMISE',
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

  function renderField(field: CampaignCardType['champs'][number]) {
    const value =
      form.informations_specifiques[field.code] ?? ''

    const commonProps = {
      required: field.obligatoire,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        updateSpecific(field.code, event.target.value),
      value,
    }

    if (field.type_champ === 'STRUCTURE') {
      return (
        <Form.Select
          {...commonProps}
        >
          <option value="">Sélectionner une structure</option>
          {authorizedStructures.map((structure) => (
            <option key={structure.id} value={structure.id}>
              {structure.nom} · {structure.code}
            </option>
          ))}
        </Form.Select>
      )
    }

    if (
      field.type_champ === 'LISTE' ||
      field.type_champ === 'CHOIX_UNIQUE'
    ) {
      return (
        <Form.Select {...commonProps}>
          <option value="">Sélectionner</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Form.Select>
      )
    }

    if (field.type_champ === 'CHOIX_MULTIPLE') {
      const selected = value ? value.split(',') : []

      return (
        <div className="border rounded p-3">
          {field.options.map((option) => (
            <Form.Check
              key={option}
              type="checkbox"
              label={option}
              checked={selected.includes(option)}
              onChange={(event) => {
                const next = event.target.checked
                  ? [...selected, option]
                  : selected.filter((item) => item !== option)

                updateSpecific(field.code, next.join(','))
              }}
            />
          ))}
        </div>
      )
    }

    if (field.type_champ === 'BOOLEEN') {
      return (
        <Form.Select {...commonProps}>
          <option value="">Sélectionner</option>
          <option value="true">Oui</option>
          <option value="false">Non</option>
        </Form.Select>
      )
    }

    if (field.type_champ === 'TEXTE_LONG') {
      return (
        <Form.Control
          as="textarea"
          rows={3}
          minLength={field.longueur_minimale ?? undefined}
          maxLength={field.longueur_maximale ?? undefined}
          {...commonProps}
        />
      )
    }

    if (field.type_champ === 'PHOTO' || field.type_champ === 'FICHIER') {
      return (
        <Form.Control
          type="file"
          accept={
            field.type_champ === 'PHOTO'
              ? 'image/*'
              : '.pdf,.jpg,.jpeg,.png'
          }
          required={field.obligatoire}
          onChange={(event) => {
            const input = event.currentTarget as HTMLInputElement
            const file = input.files?.[0]

            if (file) {
              updateSpecific(field.code, file.name)
            }
          }}
        />
      )
    }

    const inputType =
      field.type_champ === 'DATE'
        ? 'date'
        : ['NOMBRE', 'NOMBRE_DECIMAL'].includes(field.type_champ)
          ? 'number'
          : field.type_champ === 'EMAIL'
            ? 'email'
            : field.type_champ === 'TELEPHONE'
              ? 'tel'
              : 'text'

    return (
      <Form.Control
        type={inputType}
        minLength={field.longueur_minimale ?? undefined}
        maxLength={field.longueur_maximale ?? undefined}
        step={field.type_champ === 'NOMBRE_DECIMAL' ? 'any' : undefined}
        {...commonProps}
      />
    )
  }

  return (
    <>
      <Modal onHide={onHide} scrollable show size="xl">
        <Form onSubmit={submit}>
          <Modal.Header closeButton>
            <Modal.Title>
              {editingRequest
                ? `Compléter ${editingRequest.reference}`
                : 'Nouveau recensement'}
            </Modal.Title>
          </Modal.Header>

          <Modal.Body>
            {error && <Alert variant="danger">{error}</Alert>}

            <div className="reference-subsection">
              <h3>1. Campagne de recensement</h3>
              <p>
                Choisissez la campagne dans laquelle cette personne
                doit être recensée.
              </p>

              <Form.Group controlId="request-campaign">
                <Form.Label>Campagne *</Form.Label>
                <Form.Select
                  required
                  disabled={Boolean(editingRequest)}
                  value={form.campagne}
                  onChange={(event) =>
                    changeCampaign(event.target.value)
                  }
                >
                  <option value="">Sélectionner une campagne</option>
                  {campaigns
                    .filter((campaign) => campaign.statut === 'ACTIVE')
                    .map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>
                        {campaign.reference} · {campaign.nom}
                      </option>
                    ))}
                </Form.Select>
              </Form.Group>

              {selectedCampaign && (
                <Alert variant="info" className="mt-3 mb-0">
                  <strong>Type de carte :</strong>{' '}
                  {selectedType?.nom ?? 'Type de carte introuvable'}
                  <br />
                  <strong>Année académique :</strong>{' '}
                  {selectedCampaign.annee_academique || '—'}
                </Alert>
              )}
            </div>

            {selectedCampaign && (
              <>
                <div className="reference-subsection">
                  <h3>2. Personne à recenser</h3>

                  <Form.Group controlId="request-person">
                    <Form.Label>Personne *</Form.Label>
                    <Form.Select
                      required
                      value={form.personne}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          personne: event.target.value,
                        }))
                      }
                    >
                      <option value="">Rechercher une personne</option>
                      {people.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.prenoms} {person.nom} ·{' '}
                          {person.identifiant_interne}
                        </option>
                      ))}
                    </Form.Select>
                  </Form.Group>

                  <Button
                    className="mt-3"
                    variant="outline-primary"
                    onClick={() => {
                      setError(null)
                      setShowPersonForm(true)
                    }}
                  >
                    <i className="bi bi-person-plus me-2" />
                    Enregistrer une nouvelle personne
                  </Button>
                </div>

                <div className="reference-subsection">
                  <h3>3. Informations de la carte</h3>

                  <div className="row g-3">
                    <div className="col-md-6">
                      <Form.Group controlId="request-origin">
                        <Form.Label>Origine *</Form.Label>
                        <Form.Select
                          value={form.origine}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              origine: event.target.value,
                            }))
                          }
                        >
                          {requestOrigins.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </div>

                    <div className="col-md-6">
                      <Form.Group controlId="request-motive">
                        <Form.Label>Motif *</Form.Label>
                        <Form.Select
                          value={form.motif}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              motif: event.target.value,
                            }))
                          }
                        >
                          {requestMotives.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </div>
                  </div>

                  {activeFields.length > 0 && (
                    <div className="mt-4">
                      <h4>Formulaire spécifique</h4>
                      <p className="text-secondary">
                        Ces champs sont définis pour le type de carte
                        de cette campagne.
                      </p>

                      <div className="row g-3">
                        {activeFields.map((field) => (
                          <div
                            className="col-md-6"
                            key={field.id ?? field.code}
                          >
                            <Form.Group
                              controlId={`request-field-${field.code}`}
                            >
                              <Form.Label>
                                {field.libelle}
                                {field.obligatoire ? ' *' : ''}
                              </Form.Label>

                              {renderField(field)}

                              {field.aide && (
                                <Form.Text>{field.aide}</Form.Text>
                              )}
                            </Form.Group>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="reference-subsection">
                  <h3>4. Documents justificatifs</h3>

                  <Form.Group controlId="request-documents">
                    <Form.Label>
                      Documents (PDF, JPEG ou PNG, 10 Mo maximum par fichier)
                    </Form.Label>
                    <Form.Control
                      accept=".pdf,.jpg,.jpeg,.png"
                      multiple
                     onChange={(event) => {
                        const input = event.currentTarget as HTMLInputElement

                        setDocuments(
                            Array.from(input.files ?? []),
                         )
                      }}
                      type="file"
                    />
                  </Form.Group>
                </div>
              </>
            )}
          </Modal.Body>

          <Modal.Footer>
            <Button onClick={onHide} variant="outline-secondary">
              Annuler
            </Button>
            <Button
              disabled={saving || !selectedCampaign || !selectedType}
              type="submit"
            >
              {saving ? (
                <Spinner animation="border" size="sm" />
              ) : editingRequest ? (
                'Renvoyer au contrôle'
              ) : (
                'Enregistrer le recensement'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal
        show={showPersonForm}
        onHide={() => setShowPersonForm(false)}
        centered
      >
        <Form onSubmit={createPerson}>
          <Modal.Header closeButton>
            <Modal.Title>Nouvelle personne</Modal.Title>
          </Modal.Header>

          <Modal.Body>
            {error && <Alert variant="danger">{error}</Alert>}

            <div className="row g-3">
              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Nom *</Form.Label>
                  <Form.Control
                    required
                    value={personForm.nom}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        nom: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Prénoms *</Form.Label>
                  <Form.Control
                    required
                    value={personForm.prenoms}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        prenoms: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Sexe</Form.Label>
                  <Form.Select
                    value={personForm.sexe}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        sexe: event.target.value,
                      })
                    }
                  >
                    <option value="">Non renseigné</option>
                    <option value="HOMME">Homme</option>
                    <option value="FEMME">Femme</option>
                    <option value="AUTRE">Autre</option>
                  </Form.Select>
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Date de naissance</Form.Label>
                  <Form.Control
                    type="date"
                    value={personForm.date_naissance}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        date_naissance: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Lieu de naissance</Form.Label>
                  <Form.Control
                    value={personForm.lieu_naissance}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        lieu_naissance: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Ville de résidence</Form.Label>
                  <Form.Control
                    value={personForm.ville_residence}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        ville_residence: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Nationalité</Form.Label>
                  <Form.Control
                    value={personForm.nationalite}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        nationalite: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>

              <div className="col-md-6">
                <Form.Group>
                  <Form.Label>Téléphone</Form.Label>
                  <Form.Control
                    type="tel"
                    value={personForm.telephone}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        telephone: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>

              <div className="col-12">
                <Form.Group>
                  <Form.Label>Adresse e-mail</Form.Label>
                  <Form.Control
                    type="email"
                    value={personForm.email}
                    onChange={(event) =>
                      setPersonForm({
                        ...personForm,
                        email: event.target.value,
                      })
                    }
                  />
                </Form.Group>
              </div>
            </div>
          </Modal.Body>

          <Modal.Footer>
            <Button
              variant="outline-secondary"
              onClick={() => setShowPersonForm(false)}
            >
              Annuler
            </Button>
            <Button disabled={creatingPerson} type="submit">
              {creatingPerson ? (
                <Spinner animation="border" size="sm" />
              ) : (
                'Enregistrer la personne'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  )
}

export function DemandesPage() {
  const [items, setItems] = useState<CardRequest[]>([])
  const [people, setPeople] = useState<PersonOption[]>([])
  const [structures, setStructures] = useState<StructureOption[]>([])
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

    const params = new URLSearchParams({
      page: String(page),
    })

    if (query) params.set('recherche', query)
    if (statusFilter) params.set('statut', statusFilter)

    Promise.all([
      apiRequest<PageResult<CardRequest>>(
        `/demandes-cartes/?${params}`,
      ),
      fetchAll<PersonOption>('/personnes/'),
      fetchAll<StructureOption>('/structures/'),
      fetchAll<CampaignCardType>('/types-cartes/'),
      fetchAll<Campaign>('/campagnes/'),
    ])
      .then(
        ([
          response,
          personItems,
          structureItems,
          types,
          campaignItems,
        ]) => {
          const pageData = requireData(response)

          if (!active) return

          setItems(pageData.results)
          setTotal(pageData.count)
          setPeople(personItems)
          setStructures(structureItems)
          setCardTypes(types)
          setCampaigns(campaignItems)
          setError(null)
        },
      )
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

  const peopleById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  )

  const typeById = useMemo(
    () => new Map(cardTypes.map((type) => [type.id, type])),
    [cardTypes],
  )

  const campaignById = useMemo(
    () => new Map(campaigns.map((campaign) => [campaign.id, campaign])),
    [campaigns],
  )

  function addPerson(person: PersonOption) {
    setPeople((current) => [
      ...current.filter((item) => item.id !== person.id),
      person,
    ])
  }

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

          requireData(
            await apiRequest('/documents-demandes/', {
              method: 'POST',
              body,
            }),
          )
        }

        setSuccess(
          `Demande ${request.reference} soumise avec ses documents.`,
        )
      } catch (uploadError) {
        setError(
          `La demande ${request.reference} est créée, mais au moins un document n'a pas été transmis : ${apiErrorMessage(uploadError)}`,
        )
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
        action={
          <Button
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
          >
            <i className="bi bi-plus-lg me-2" aria-hidden="true" />
            Nouveau recensement
          </Button>
        }
        description="Collectez, consultez et suivez les personnes recensées dans les campagnes."
        title="Recensement"
      />

      {success && (
        <Alert
          dismissible
          onClose={() => setSuccess(null)}
          variant="success"
        >
          {success}
        </Alert>
      )}

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="reference-toolbar">
        <Form
          className="reference-search"
          onSubmit={submitSearch}
          role="search"
        >
          <i className="bi bi-search" aria-hidden="true" />
          <Form.Control
            aria-label="Rechercher une demande"
            onChange={(event) =>
              setQueryInput(event.target.value)
            }
            placeholder="Référence ou nom de personne…"
            value={queryInput}
          />
          <Button type="submit" variant="outline-primary">
            Rechercher
          </Button>
        </Form>

        <div className="d-flex align-items-center gap-3">
          <Form.Select
            aria-label="Filtrer les demandes par statut"
            onChange={(event) => {
              setLoading(true)
              setPage(1)
              setStatusFilter(event.target.value)
            }}
            value={statusFilter}
          >
            <option value="">Tous les statuts</option>
            {requestStatuses.map((status) => (
              <option key={status} value={status}>
                {requestStatusLabels[status]}
              </option>
            ))}
          </Form.Select>

          <span className="small text-secondary">
            {total} demande(s)
          </span>
        </div>
      </div>

      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead>
            <tr>
              <th>Photo</th>
              <th>Référence / personne</th>
              <th>Identifiant interne</th>
              <th>Carte</th>
              <th>Campagne</th>
              <th>Motif</th>
              <th>Date</th>
              <th>Source</th>
              <th>Statut</th>
              <th>Documents</th>
              <th aria-label="Actions" />
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="table-state" colSpan={11}>
                  <Spinner animation="border" size="sm" /> Chargement…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td className="table-state" colSpan={11}>
                  Aucune demande trouvée.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const person = peopleById.get(item.personne)

                return (
                  <tr key={item.id}>
                    <td>
                      {person?.photographie ? (
                        <img
                          alt=""
                          src={person.photographie}
                          style={{
                            height: '44px',
                            width: '44px',
                            objectFit: 'cover',
                            borderRadius: '50%',
                          }}
                        />
                      ) : (
                        <div className="text-secondary text-center">
                          <i className="bi bi-person-circle fs-3" />
                        </div>
                      )}
                    </td>

                    <td>
                      <div className="table-primary-text">
                        {item.reference}
                      </div>
                      <div className="table-secondary-text">
                        {person
                          ? `${person.prenoms} ${person.nom}`
                          : `Personne #${item.personne}`}
                      </div>
                    </td>

                    <td className="table-code">
                      {person?.identifiant_interne ??
                        `Personne #${item.personne}`}
                    </td>

                    <td>
                      {typeById.get(item.type_carte)?.nom ??
                        `Type #${item.type_carte}`}
                    </td>

                    <td>
                      {item.campagne
                        ? campaignById.get(item.campagne)?.nom ??
                          `#${item.campagne}`
                        : '—'}
                    </td>

                    <td>
                      {requestMotives.find(
                        ([value]) => value === item.motif,
                      )?.[1] ?? item.motif}
                    </td>

                    <td>{item.date_demande}</td>

                    <td>
                      {{
                        AGENT: 'Agent',
                        MOBILE: 'Mobile',
                        WEB_PUBLIC: 'Web',
                        ADMINISTRATION: 'Administration',
                      }[item.source_collecte] ??
                        item.source_collecte}
                    </td>

                    <td>
                      <Badge
                        bg={
                          ['VALIDEE', 'CONVERTIE'].includes(item.statut)
                            ? 'success-subtle'
                            : ['REFUSEE', 'ANNULEE'].includes(item.statut)
                              ? 'danger-subtle'
                              : 'light'
                        }
                        text={
                          ['VALIDEE', 'CONVERTIE'].includes(item.statut)
                            ? 'success'
                            : ['REFUSEE', 'ANNULEE'].includes(item.statut)
                              ? 'danger'
                              : 'secondary'
                        }
                      >
                        {requestStatusLabels[item.statut]}
                      </Badge>
                    </td>

                    <td>
                      {item.documents.length === 0 ? (
                        '—'
                      ) : (
                        <div className="d-grid gap-1">
                          {item.documents.map((document) => (
                            <a
                              href={document.fichier}
                              key={document.id}
                              rel="noreferrer"
                              target="_blank"
                            >
                              {document.libelle}
                            </a>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="text-end">
                      {item.statut === 'A_CORRIGER' && (
                        <Button
                          onClick={() => {
                            setEditing(item)
                            setModalOpen(false)
                          }}
                          size="sm"
                          variant="outline-primary"
                        >
                          Compléter
                        </Button>
                      )}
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

      {(modalOpen || editing) && (
        <RequestModal
          key={editing?.id ?? 'new-request'}
          campaigns={campaigns}
          cardTypes={cardTypes}
          onHide={() => {
            setModalOpen(false)
            setEditing(null)
          }}
          onSaved={saved}
          onPersonCreated={addPerson}
          people={people}
          structures={structures}
          request={editing ?? undefined}
        />
      )}
    </div>
  )
}
