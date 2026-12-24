import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Alert, Badge, Button, Card, Form, Spinner } from 'react-bootstrap'
import { useParams } from 'react-router-dom'
import { apiRequest } from '../../shared/api/client'
import { apiErrorMessage } from './api'
import { optionsChampStructure } from './structureFieldOptions'
import type { CardField, Structure } from '../referentiels/types'
import {
  createUnifiedRecensementFields,
  distributeUnifiedValues,
  initialUnifiedFieldValues,
  personFieldOptionLabels,
  type UnifiedRecensementField,
} from './unifiedRecensementFields'

type PublicCampaign = {
  reference: string
  nom: string
  description: string
  instructions: string
  date_fin: string
  annee_academique: string
  formulaire_version: number
  type_carte: {
    id: number
    nom: string
    photographie_obligatoire: boolean
    documents_obligatoires: boolean
    champs: CardField[]
  }
  structures: Structure[]
}

type SubmissionReceipt = {
  reference: string
  message?: string
}

const today = new Date().toISOString().slice(0, 10)

export function PublicCampaignPage() {
  const { jeton = '' } = useParams()
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null)
  const [files, setFiles] = useState<Record<string, File[]>>({})
  const [submissionKey] = useState(() => crypto.randomUUID())
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    apiRequest<PublicCampaign>(`/public/campagnes/${jeton}/`, {
      authenticated: false,
    })
      .then((response) => {
        if (!response) throw new Error('Le serveur n’a pas renvoyé le formulaire.')
        if (active) {
          setCampaign(response)
          const unifiedFields = createUnifiedRecensementFields(
            response.type_carte.champs,
            {
              photographyRequired: response.type_carte.photographie_obligatoire,
              documentsRequired: response.type_carte.documents_obligatoires,
            },
          )
          setFieldValues(initialUnifiedFieldValues(unifiedFields))
          setFiles({})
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
  }, [jeton])

  const fields = useMemo(
    () =>
      createUnifiedRecensementFields(campaign?.type_carte.champs ?? [], {
        photographyRequired: campaign?.type_carte.photographie_obligatoire,
        documentsRequired: campaign?.type_carte.documents_obligatoires,
      }),
    [campaign],
  )

  function changeFieldValue(field: UnifiedRecensementField, value: string) {
    const cardField = field.cardField
    if (!cardField || cardField.type_champ !== 'STRUCTURE') {
      setFieldValues((current) => ({ ...current, [field.key]: value }))
      return
    }
    const structureFields = fields.filter(
      (item) => item.cardField?.type_champ === 'STRUCTURE',
    )
    const index = structureFields.findIndex(
      (item) => item.cardField?.code === cardField.code,
    )
    setFieldValues((current) => {
      const next = { ...current, [field.key]: value }
      structureFields.slice(index + 1).forEach((item) => {
        next[item.key] = ''
      })
      return next
    })
  }

  function parentFieldFor(field: UnifiedRecensementField) {
    const cardField = field.cardField
    if (!cardField) return undefined
    const structureFields = fields.filter(
      (item) => item.cardField?.type_champ === 'STRUCTURE',
    )
    const index = structureFields.findIndex(
      (item) => item.cardField?.code === cardField.code,
    )
    return structureFields
      .slice(0, index)
      .reverse()
      .find((item) => item.cardField?.type_champ === 'STRUCTURE')
  }

  function setFieldFiles(key: string, selectedFiles: File[]) {
    setFiles((current) => {
      const next = { ...current }
      if (selectedFiles.length) next[key] = selectedFiles
      else delete next[key]
      return next
    })
  }

  function renderField(field: UnifiedRecensementField) {
    const cardField = field.cardField
    const value = fieldValues[field.key] ?? ''
    const parentField = cardField?.type_champ === 'STRUCTURE'
      ? parentFieldFor(field)
      : undefined
    const parentValue = parentField
      ? fieldValues[parentField.key]
      : undefined
    const commonProps = {
      required: field.obligatoire && field.type_champ !== 'FICHIER',
      onChange: (
        event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
      ) => changeFieldValue(field, event.target.value),
      value,
    }

    if (field.type_champ === 'LISTE' || field.type_champ === 'CHOIX_UNIQUE') {
      return (
        <Form.Select {...commonProps}>
          <option value="">Sélectionner</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {personFieldOptionLabels[option] ?? option}
            </option>
          ))}
        </Form.Select>
      )
    }

    if (field.type_champ === 'CHOIX_MULTIPLE') {
      const selected = value.split('|').filter(Boolean)
      return (
        <div className="d-flex flex-column gap-2">
          {field.options.map((option) => (
            <Form.Check
              checked={selected.includes(option)}
              id={`${field.key}-${option}`}
              key={option}
              label={option}
              onChange={(event) => {
                const next = event.target.checked
                  ? [...selected, option]
                  : selected.filter((item) => item !== option)
                changeFieldValue(field, next.join('|'))
              }}
              required={field.obligatoire && selected.length === 0}
              type="checkbox"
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

    if (field.type_champ === 'STRUCTURE' && cardField) {
      const specificValues = Object.fromEntries(
        fields.flatMap((item) =>
          item.cardField
            ? [[item.cardField.code, fieldValues[item.key] ?? '']]
            : [],
        ),
      )
      const cardFields = campaign?.type_carte.champs.filter((item) => item.actif) ?? []
      return (
        <Form.Select
          disabled={Boolean(parentField && !parentValue)}
          {...commonProps}
        >
          <option value="">
            {parentField && !parentValue
              ? `Sélectionnez d’abord ${parentField.libelle.toLowerCase()}`
              : 'Sélectionner'}
          </option>
          {optionsChampStructure(
            cardField,
            cardFields,
            campaign?.structures ?? [],
            specificValues,
          ).map((structure) => (
            <option key={structure.id} value={structure.id}>{structure.nom}</option>
          ))}
        </Form.Select>
      )
    }

    if (field.type_champ === 'PHOTO' || field.type_champ === 'FICHIER') {
      const multiple = Boolean(field.multipleFiles)
      const currentFiles = files[field.key] ?? []
      return (
        <Form.Control
          accept={field.type_champ === 'PHOTO' ? 'image/jpeg,image/png' : '.pdf,.jpg,.jpeg,.png'}
          multiple={multiple}
          onChange={(event) => {
            const input = event.currentTarget as HTMLInputElement
            const selectedFiles = Array.from(input.files ?? [])
            setFieldFiles(field.key, selectedFiles)
            if (!multiple) {
              changeFieldValue(field, selectedFiles[0]?.name ?? '')
            }
          }}
          required={field.obligatoire && !currentFiles.length}
          type="file"
        />
      )
    }

    if (field.type_champ === 'TEXTE_LONG') {
      return (
        <Form.Control
          as="textarea"
          maxLength={cardField?.longueur_maximale ?? undefined}
          minLength={cardField?.longueur_minimale ?? undefined}
          rows={3}
          {...commonProps}
        />
      )
    }

    const maxLengths: Partial<Record<NonNullable<typeof field.personField>, number>> = {
      nom: 150,
      prenoms: 200,
      lieu_naissance: 150,
      ville_residence: 150,
      nationalite: 100,
      telephone: 30,
      matricule: 100,
    }
    return (
      <Form.Control
        max={field.personField === 'date_naissance' ? today : undefined}
        maxLength={cardField?.longueur_maximale ?? (
          field.personField ? maxLengths[field.personField] : undefined
        )}
        minLength={cardField?.longueur_minimale ?? undefined}
        step={field.type_champ === 'NOMBRE_DECIMAL' ? 'any' : undefined}
        type={
          field.type_champ === 'DATE' ? 'date'
            : ['NOMBRE', 'NOMBRE_DECIMAL'].includes(field.type_champ) ? 'number'
              : field.type_champ === 'EMAIL' ? 'email'
                : field.type_champ === 'TELEPHONE' ? 'tel' : 'text'
        }
        {...commonProps}
      />
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!campaign) return
    setSubmitting(true)
    setError(null)

    const destinations = distributeUnifiedValues(fields, fieldValues)
    const matricule = destinations.person.matricule ?? ''
    const email = destinations.person.email ?? ''
    const dateNaissance = destinations.person.date_naissance ?? ''
    const documentFiles = fields.flatMap((field) =>
      field.type_champ === 'FICHIER' ? files[field.key] ?? [] : [],
    )
    const photoField = fields.find((field) => field.personField === 'photographie')
    const photo = photoField ? files[photoField.key]?.[0] : undefined
    if (!matricule.trim() && (!email.trim() || !dateNaissance)) {
      setError('Saisissez un matricule, ou un e-mail et une date de naissance.')
      setSubmitting(false)
      return
    }
    if (campaign.type_carte.photographie_obligatoire && !photo) {
      setError('Ajoutez une photographie pour cette campagne.')
      setSubmitting(false)
      return
    }
    if (campaign.type_carte.documents_obligatoires && documentFiles.length === 0) {
      setError('Ajoutez au moins un justificatif pour cette campagne.')
      setSubmitting(false)
      return
    }

    const payload = new FormData()
    payload.set('cle_idempotence', submissionKey)
    for (const key of [
      'nom',
      'prenoms',
      'sexe',
      'date_naissance',
      'lieu_naissance',
      'ville_residence',
      'nationalite',
      'telephone',
      'email',
      'matricule',
    ] as const) {
      const value = destinations.person[key] ?? ''
      payload.set(key, typeof value === 'string' ? value.trim() : '')
    }
    payload.set('informations_specifiques', JSON.stringify(destinations.specific))

    if (photo) payload.set('photographie', photo)
    documentFiles.forEach((file) => payload.append('documents', file))

    try {
      const result = await apiRequest<SubmissionReceipt>(
        `/public/campagnes/${jeton}/`,
        { method: 'POST', body: payload, authenticated: false },
      )
      if (!result) throw new Error('La demande a été envoyée sans reçu de confirmation.')
      setReceipt(result)
    } catch (submitError) {
      setError(apiErrorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="public-page">
        <div className="text-center p-5"><Spinner animation="border" /> <span className="ms-2">Chargement du formulaire…</span></div>
      </main>
    )
  }

  return (
    <main className="public-page">
      <div className="public-page-header">
        <div className="public-brand">
          <div className="brand-mark"><i aria-hidden="true" className="bi bi-person-vcard-fill" /></div>
          <div>
            <div className="public-brand-title">CARTE-INSTA</div>
            <div className="public-brand-subtitle">Formulaire de recensement</div>
          </div>
        </div>
        {campaign && <Badge bg="success-subtle" text="success">Campagne ouverte</Badge>}
      </div>

      <div className="public-form-container">
        {error && !campaign ? (
          <Card className="public-form-card"><Card.Body><Alert className="mb-0" variant="warning">
            Ce lien de collecte est indisponible. Vérifiez le lien auprès de votre établissement.
          </Alert></Card.Body></Card>
        ) : campaign && (
          <>
            <div className="public-intro">
              <div className="eyebrow">DEMANDE DE CARTE · {campaign.reference}</div>
              <h1>{campaign.nom}</h1>
              {campaign.description && <p>{campaign.description}</p>}
              {campaign.annee_academique && <Badge bg="light" text="dark">{campaign.annee_academique}</Badge>}
              <div className="public-deadline">Clôture des inscriptions : {campaign.date_fin}</div>
            </div>

            {receipt ? (
              <Card className="public-form-card public-success-card">
                <Card.Body>
                  <div className="public-success-icon"><i aria-hidden="true" className="bi bi-check2" /></div>
                  <h2>Demande transmise</h2>
                  <p>{receipt.message ?? 'Votre demande a bien été reçue par l’établissement.'}</p>
                  <div className="public-receipt">Référence à conserver : <strong>{receipt.reference}</strong></div>
                  <p className="small text-secondary mt-3 mb-0">Cette confirmation ne signifie pas encore que votre demande est validée.</p>
                </Card.Body>
              </Card>
            ) : (
              <Card className="public-form-card">
                <Card.Body>
                  {campaign.instructions && <Alert variant="info">{campaign.instructions}</Alert>}
                  <Alert variant="info">
                    En envoyant ce formulaire, la demande sera liée à votre fiche
                    personne, créée automatiquement si nécessaire. Aucun compte
                    ni fiche préalable n’est nécessaire.
                  </Alert>
                  {error && <Alert variant="danger" role="alert">{error}</Alert>}
                  <Form onSubmit={(event) => void submit(event)}>
                    <header className="mb-4">
                      <h2 className="h4">Formulaire de recensement</h2>
                      <p className="text-secondary mb-0">
                        Renseignez les informations demandées pour votre inscription.
                      </p>
                    </header>
                    <div className="row g-3">
                      {fields.map((field) => (
                        <div className="col-md-6" key={field.key}>
                          <Form.Group controlId={`public-field-${field.key}`}>
                            <Form.Label>
                              {field.libelle}{field.obligatoire ? ' *' : ''}
                            </Form.Label>
                            {renderField(field)}
                            {field.aide && <Form.Text>{field.aide}</Form.Text>}
                          </Form.Group>
                        </div>
                      ))}
                    </div>

                    <div className="public-submit-row">
                      <p><i aria-hidden="true" className="bi bi-shield-check me-2" />Vérifiez vos informations avant l’envoi.</p>
                      <Button disabled={submitting} type="submit" size="lg">
                        {submitting ? <><Spinner animation="border" size="sm" className="me-2" />Envoi…</> : <>Envoyer ma demande <i aria-hidden="true" className="bi bi-arrow-right ms-2" /></>}
                      </Button>
                    </div>
                  </Form>
                </Card.Body>
              </Card>
            )}
          </>
        )}
      </div>
      <footer className="public-footer">CARTE-INSTA · Les informations transmises seront traitées par votre établissement.</footer>
    </main>
  )
}
