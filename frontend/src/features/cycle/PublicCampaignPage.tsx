import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Alert, Badge, Button, Card, Form, Spinner } from 'react-bootstrap'
import { useParams } from 'react-router-dom'
import { apiRequest } from '../../shared/api/client'
import { apiErrorMessage } from './api'
import type { CardField, Structure } from '../referentiels/types'

type PublicCampaign = {
  reference: string
  nom: string
  description: string
  instructions: string
  date_fin: string
  annee_academique: string
  formulaire_version: number
  type_carte: {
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

function valueForField(field: CardField, value: string): unknown {
  if (value === '') return ''
  if (['NOMBRE', 'NOMBRE_DECIMAL', 'STRUCTURE'].includes(field.type_champ)) {
    return Number(value)
  }
  if (field.type_champ === 'BOOLEEN') return value === 'true'
  if (field.type_champ === 'CHOIX_MULTIPLE') {
    return value ? value.split('|') : []
  }
  return value
}

function availableStructures(
  field: CardField,
  structures: Structure[],
  values: Record<string, string>,
  fields: CardField[],
): Structure[] {
  const index = fields.findIndex((item) => item.code === field.code)
  const previousStructureField = [...fields]
    .slice(0, index)
    .reverse()
    .find((item) => item.type_champ === 'STRUCTURE')
  const parentValue = previousStructureField
    ? values[previousStructureField.code]
    : ''
  return structures.filter((structure) => {
    if (!parentValue) return true
    return structure.structure_parente === Number(parentValue)
  })
}

export function PublicCampaignPage() {
  const { jeton = '' } = useParams()
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null)
  const [photo, setPhoto] = useState<File | null>(null)
  const [documents, setDocuments] = useState<File[]>([])
  const [submissionKey] = useState(() => crypto.randomUUID())
  const [personal, setPersonal] = useState({
    nom: '',
    prenoms: '',
    sexe: '',
    date_naissance: '',
    lieu_naissance: '',
    ville_residence: '',
    nationalite: '',
    telephone: '',
    email: '',
    matricule: '',
  })
  const [specific, setSpecific] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    apiRequest<PublicCampaign>(`/public/campagnes/${jeton}/`, {
      authenticated: false,
    })
      .then((response) => {
        if (!response) throw new Error('Le serveur n’a pas renvoyé le formulaire.')
        if (active) {
          setCampaign(response)
          setSpecific(Object.fromEntries(
            response.type_carte.champs.map((field) => [field.code, field.valeur_defaut ?? '']),
          ))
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
    () => campaign?.type_carte.champs.filter((field) => field.actif) ?? [],
    [campaign],
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!campaign) return
    setSubmitting(true)
    setError(null)

    const matriculeField = fields.find(
      (field) => field.type_champ === 'MATRICULE' || field.code.toLowerCase() === 'matricule',
    )
    const matricule = personal.matricule || (matriculeField ? specific[matriculeField.code] : '')
    const payload = new FormData()
    payload.set('cle_idempotence', submissionKey)
    payload.set('nom', personal.nom.trim())
    payload.set('prenoms', personal.prenoms.trim())
    payload.set('sexe', personal.sexe)
    payload.set('date_naissance', personal.date_naissance)
    payload.set('lieu_naissance', personal.lieu_naissance)
    payload.set('ville_residence', personal.ville_residence)
    payload.set('nationalite', personal.nationalite)
    payload.set('telephone', personal.telephone)
    payload.set('email', personal.email)
    payload.set('matricule', matricule)
    payload.set('informations_specifiques', JSON.stringify(
      Object.fromEntries(fields.map((field) => [
        field.code,
        valueForField(field, specific[field.code] ?? ''),
      ])),
    ))
    if (photo) payload.set('photographie', photo)
    documents.forEach((document) => payload.append('documents', document))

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
            <div className="public-brand-subtitle">Formulaire de collecte étudiant</div>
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
                    <section className="public-form-section">
                      <div className="public-section-heading">
                        <span>01</span><div><h2>Informations personnelles</h2><p>Les champs marqués d’un astérisque sont obligatoires.</p></div>
                      </div>
                      <div className="row g-3">
                        <div className="col-md-6"><Form.Group controlId="public-nom"><Form.Label>Nom *</Form.Label><Form.Control maxLength={150} onChange={(event) => setPersonal({ ...personal, nom: event.target.value })} required value={personal.nom} /></Form.Group></div>
                        <div className="col-md-6"><Form.Group controlId="public-prenoms"><Form.Label>Prénom(s) *</Form.Label><Form.Control maxLength={200} onChange={(event) => setPersonal({ ...personal, prenoms: event.target.value })} required value={personal.prenoms} /></Form.Group></div>
                        <div className="col-md-4"><Form.Group controlId="public-sexe"><Form.Label>Sexe</Form.Label><Form.Select onChange={(event) => setPersonal({ ...personal, sexe: event.target.value })} value={personal.sexe}><option value="">Sélectionner</option><option value="FEMME">Femme</option><option value="HOMME">Homme</option><option value="AUTRE">Autre</option></Form.Select></Form.Group></div>
                        <div className="col-md-4"><Form.Group controlId="public-birth"><Form.Label>Date de naissance</Form.Label><Form.Control max={today} onChange={(event) => setPersonal({ ...personal, date_naissance: event.target.value })} type="date" value={personal.date_naissance} /></Form.Group></div>
                        <div className="col-md-4"><Form.Group controlId="public-birth-place"><Form.Label>Lieu de naissance</Form.Label><Form.Control maxLength={150} onChange={(event) => setPersonal({ ...personal, lieu_naissance: event.target.value })} value={personal.lieu_naissance} /></Form.Group></div>
                        <div className="col-md-4"><Form.Group controlId="public-city"><Form.Label>Ville de résidence</Form.Label><Form.Control maxLength={150} onChange={(event) => setPersonal({ ...personal, ville_residence: event.target.value })} value={personal.ville_residence} /></Form.Group></div>
                        <div className="col-md-6"><Form.Group controlId="public-nationality"><Form.Label>Nationalité</Form.Label><Form.Control maxLength={100} onChange={(event) => setPersonal({ ...personal, nationalite: event.target.value })} value={personal.nationalite} /></Form.Group></div>
                        <div className="col-md-6"><Form.Group controlId="public-phone"><Form.Label>Téléphone</Form.Label><Form.Control maxLength={30} onChange={(event) => setPersonal({ ...personal, telephone: event.target.value })} type="tel" value={personal.telephone} /></Form.Group></div>
                        <div className="col-md-6"><Form.Group controlId="public-email"><Form.Label>E-mail</Form.Label><Form.Control onChange={(event) => setPersonal({ ...personal, email: event.target.value })} type="email" value={personal.email} /></Form.Group></div>
                        {!fields.some((field) => field.type_champ === 'MATRICULE' || field.code.toLowerCase() === 'matricule') && <div className="col-md-6"><Form.Group controlId="public-matricule"><Form.Label>Matricule étudiant</Form.Label><Form.Control maxLength={100} onChange={(event) => setPersonal({ ...personal, matricule: event.target.value })} value={personal.matricule} /></Form.Group></div>}
                      </div>
                    </section>

                    {fields.length > 0 && (
                      <section className="public-form-section">
                        <div className="public-section-heading">
                          <span>02</span><div><h2>Informations demandées</h2><p>Type de carte : {campaign.type_carte.nom}</p></div>
                        </div>
                        <div className="row g-3">
                          {fields.map((field) => (
                            <div className="col-md-6" key={field.id ?? field.code}>
                              <Form.Group controlId={`public-field-${field.code}`}>
                                <Form.Label>{field.libelle}{field.obligatoire ? ' *' : ''}</Form.Label>
                                {['LISTE', 'CHOIX_UNIQUE'].includes(field.type_champ) ? (
                                  <Form.Select onChange={(event) => setSpecific({ ...specific, [field.code]: event.target.value })} required={field.obligatoire} value={specific[field.code] ?? ''}>
                                    <option value="">Sélectionner</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                                  </Form.Select>
                                ) : field.type_champ === 'BOOLEEN' ? (
                                  <Form.Select onChange={(event) => setSpecific({ ...specific, [field.code]: event.target.value })} required={field.obligatoire} value={specific[field.code] ?? ''}>
                                    <option value="">Sélectionner</option><option value="true">Oui</option><option value="false">Non</option>
                                  </Form.Select>
                                ) : field.type_champ === 'CHOIX_MULTIPLE' ? (
                                  <div className="d-flex flex-column gap-2">
                                    {field.options.map((option) => {
                                      const selected = (specific[field.code] ?? '').split('|').filter(Boolean)
                                      return (
                                        <Form.Check
                                          checked={selected.includes(option)}
                                          id={`public-field-${field.code}-${option}`}
                                          key={option}
                                          label={option}
                                          onChange={(event) => {
                                            const next = event.target.checked
                                              ? [...selected, option]
                                              : selected.filter((item) => item !== option)
                                            setSpecific({ ...specific, [field.code]: next.join('|') })
                                          }}
                                          type="checkbox"
                                        />
                                      )
                                    })}
                                  </div>
                                ) : field.type_champ === 'STRUCTURE' ? (
                                  <Form.Select onChange={(event) => setSpecific({ ...specific, [field.code]: event.target.value })} required={field.obligatoire} value={specific[field.code] ?? ''}>
                                    <option value="">Sélectionner</option>
                                    {availableStructures(field, campaign.structures, specific, fields).map((structure) => <option key={structure.id} value={structure.id}>{structure.nom}</option>)}
                                  </Form.Select>
                                ) : field.type_champ === 'TEXTE_LONG' ? (
                                  <Form.Control as="textarea" maxLength={field.longueur_maximale ?? undefined} minLength={field.longueur_minimale ?? undefined} onChange={(event) => setSpecific({ ...specific, [field.code]: event.target.value })} required={field.obligatoire} rows={3} value={specific[field.code] ?? ''} />
                                ) : (
                                  <Form.Control
                                    maxLength={field.longueur_maximale ?? undefined}
                                    minLength={field.longueur_minimale ?? undefined}
                                    onChange={(event) => {
                                      setSpecific({ ...specific, [field.code]: event.target.value })
                                      if (field.type_champ === 'MATRICULE' || field.code.toLowerCase() === 'matricule') {
                                        setPersonal((current) => ({ ...current, matricule: event.target.value }))
                                      }
                                    }}
                                    required={field.obligatoire}
                                    step={field.type_champ === 'NOMBRE_DECIMAL' ? 'any' : undefined}
                                    type={
                                      field.type_champ === 'DATE' ? 'date'
                                        : ['NOMBRE', 'NOMBRE_DECIMAL'].includes(field.type_champ) ? 'number'
                                          : field.type_champ === 'EMAIL' ? 'email'
                                            : field.type_champ === 'TELEPHONE' ? 'tel' : 'text'
                                    }
                                    value={specific[field.code] ?? ''}
                                  />
                                )}
                                {field.aide && <Form.Text>{field.aide}</Form.Text>}
                              </Form.Group>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    <section className="public-form-section">
                      <div className="public-section-heading">
                        <span>03</span><div><h2>Photo et justificatifs</h2><p>Les documents ne seront visibles que par les agents autorisés.</p></div>
                      </div>
                      <div className="row g-3">
                        <div className="col-md-6"><Form.Group controlId="public-photo"><Form.Label>Photographie{campaign.type_carte.photographie_obligatoire ? ' *' : ''}</Form.Label><Form.Control accept="image/jpeg,image/png" onChange={(event) => { if (event.target instanceof HTMLInputElement) setPhoto(event.target.files?.[0] ?? null) }} required={campaign.type_carte.photographie_obligatoire} type="file" /><Form.Text>JPEG ou PNG, 5 Mo maximum.</Form.Text></Form.Group></div>
                        <div className="col-md-6"><Form.Group controlId="public-documents"><Form.Label>Justificatifs{campaign.type_carte.documents_obligatoires ? ' *' : ''}</Form.Label><Form.Control accept=".pdf,.jpg,.jpeg,.png" multiple onChange={(event) => { if (event.target instanceof HTMLInputElement) setDocuments(Array.from(event.target.files ?? [])) }} required={campaign.type_carte.documents_obligatoires} type="file" /><Form.Text>PDF, JPEG ou PNG, 10 Mo maximum par document.</Form.Text></Form.Group></div>
                      </div>
                    </section>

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
