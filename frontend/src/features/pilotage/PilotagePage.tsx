import { useEffect, useState, type FormEvent } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Form,
  Modal,
  Nav,
  Spinner,
  Table,
} from 'react-bootstrap'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { apiRequest, downloadApiFile } from '../../shared/api/client'
import { PageHeading } from '../../shared/components/PageHeading'
import { apiErrorMessage, fetchAll, requireData } from '../cycle/api'
import type { Campaign, CampaignCardType, PageResult, PersonOption } from '../cycle/types'
import type { AuthUser, UserRole } from '../auth/types'
import type { CardField } from '../referentiels/types'

type DashboardData = {
  total_personnes: number
  total_demandes: number
  demandes_par_statut: Record<string, number>
  total_attributions: number
  attributions_par_statut: Record<string, number>
  campagnes_par_statut: Record<string, number>
  recensements_par_campagne: { campagne_id: number | null; campagne__nom: string | null; nombre: number }[]
  recensements_par_type_carte: { type_carte_id: number; type_carte__nom: string; nombre: number }[]
  recensements_par_source: { source_collecte: string; nombre: number }[]
  recensements_par_structure: { personne__appartenances__structure_id: number; personne__appartenances__structure__nom: string; nombre: number }[]
  recensements_par_agent: { agent_responsable_id: number; agent_responsable__first_name: string; agent_responsable__last_name: string; agent_responsable__email: string; nombre: number }[]
  evolution_journaliere: { date_demande: string; nombre: number }[]
  doublons_potentiels: number
  corrections_effectuees: number
}

type ReportBarItem = { label: string; value: number }

export function ReportBarChart({
  title,
  items,
}: {
  title: string
  items: ReportBarItem[]
}) {
  const sortedItems = [...items]
    .filter((item) => item.value > 0)
    .sort((left, right) => right.value - left.value)
  const visibleItems = sortedItems.slice(0, 8)
  const otherCount = sortedItems.slice(8).reduce((total, item) => total + item.value, 0)
  if (otherCount > 0) visibleItems.push({ label: 'Autres', value: otherCount })
  const maximum = Math.max(...visibleItems.map((item) => item.value), 1)

  return (
    <div aria-label={`Comparaison ${title}`} role="group">
      {visibleItems.length === 0 ? (
        <p className="small text-secondary mb-0">Aucune donnée.</p>
      ) : (
        <div className="d-grid gap-3">
          {visibleItems.map((item, index) => (
            <div key={`${item.label}-${index}`}>
              <div className="d-flex justify-content-between gap-2 small mb-1">
                <span className="text-break">{item.label}</span>
                <strong>{item.value.toLocaleString('fr-FR')}</strong>
              </div>
              <div
                aria-label={`${item.label} : ${item.value}`}
                aria-valuemax={maximum}
                aria-valuemin={0}
                aria-valuenow={item.value}
                className="progress"
                role="progressbar"
                style={{ height: '0.55rem' }}
              >
                <div
                  className="progress-bar"
                  style={{ width: `${(item.value / maximum) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

type ExportRecord = {
  id: number
  reference: string
  campagne: number | null
  type_carte: number | null
  utilisateur: number
  format_fichier: string
  nombre_lignes: number
  criteres: Record<string, unknown>
  cree_le: string
}

type ExportProfile = {
  id: number
  nom: string
  type_carte: number | null
  format_fichier: string
  champs: { code: string; libelle: string }[]
  cree_le: string
  modifie_le: string
}

type ExportPreview = {
  nombre_selectionne: number
  nombre_dossiers_valides: number
  photographies_disponibles: number
  photographies_manquantes: number
  dossiers_incomplets: number
  doublons_potentiels: number
  anomalies: { type: string; reference: string; identifiant_interne: string; details: string }[]
  anomalies_limitees: boolean
  inclut_non_valides: boolean
}

type ImportPreview = {
  id: number
  fichier: string
  nombre_lignes: number
  erreurs: { ligne: number; champ?: string; message: string }[]
  avertissements: { ligne: number; message: string }[]
  confirmation_possible: boolean
}

type ImportHistory = {
  id: number
  fichier_source: string
  statut: string
  erreurs: ImportPreview['erreurs']
  avertissements: ImportPreview['avertissements']
  cree_le: string
  importe_le: string | null
}

type Notification = {
  id: number
  titre: string
  message: string
  lien: string
  lue: boolean
  cree_le: string
}

type SystemParameter = {
  id: number
  cle: string
  valeur: unknown
  description: string
  modifie_par: number | null
  modifie_le: string
}

type ActivityLog = {
  id: number
  utilisateur: number | null
  action: string
  chemin: string
  code_reponse: number
  adresse_ip: string | null
  cree_le: string
}

type ExportField = { code: string; libelle: string }

const exportStatuses = [
  ['EN_PREPARATION', 'En préparation (dossier validé)'],
  ['PRETE_PRODUCTION', 'Prête pour production'],
  ['EN_PRODUCTION', 'En production'],
  ['PRODUITE', 'Produite'],
  ['PRETE_DELIVRANCE', 'Prête à être délivrée'],
  ['DELIVREE', 'Délivrée'],
  ['ACTIVE', 'Active'],
  ['EXPIREE', 'Expirée'],
  ['SUSPENDUE', 'Suspendue'],
  ['REMPLACEE', 'Remplacée'],
  ['ANNULEE', 'Annulée'],
] as const

const userRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'AGENT',
  'CONTROLEUR',
  'RESPONSABLE_VALIDATION',
  'RESPONSABLE_PRODUCTION',
  'AGENT_DELIVRANCE',
]

function DashboardPanel() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    apiRequest<DashboardData>('/rapports/tableau-de-bord/')
      .then((response) => {
        if (!response) throw new Error('Le serveur a renvoyé une réponse vide.')
        if (active) {
          setData(response)
          setError(null)
        }
      })
      .catch((loadError: unknown) => { if (active) setError(apiErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const cards = data ? [
    { title: 'Personnes référencées', value: data.total_personnes, icon: 'bi-people' },
    { title: 'Demandes de cartes', value: data.total_demandes, icon: 'bi-inbox' },
    { title: 'Attributions', value: data.total_attributions, icon: 'bi-credit-card' },
    { title: 'Campagnes', value: Object.values(data.campagnes_par_statut).reduce((sum, count) => sum + count, 0), icon: 'bi-megaphone' },
  ] : []

  return (
    <section>
      {error && <Alert variant="danger">{error}</Alert>}
      {loading ? (
        <div className="text-center p-5"><Spinner animation="border" /> <span className="ms-2">Chargement du tableau de bord…</span></div>
      ) : data ? (
        <>
          <div className="row g-3 mb-4">
            {cards.map((item) => (
              <div className="col-12 col-sm-6 col-xl-3" key={item.title}>
                <Card className="h-100">
                  <Card.Body>
                    <div className="d-flex align-items-center justify-content-between">
                      <span className="small text-secondary">{item.title}</span>
                      <i aria-hidden="true" className={`bi ${item.icon} text-primary fs-5`} />
                    </div>
                    <div className="display-6 fw-semibold text-primary mt-2">{item.value.toLocaleString('fr-FR')}</div>
                  </Card.Body>
                </Card>
              </div>
            ))}
          </div>
          <div className="row g-3">
            <div className="col-lg-6">
              <Card>
                <Card.Body>
                  <h2 className="h6 mb-3">Demandes par statut</h2>
                  {Object.entries(data.demandes_par_statut).length === 0 ? <p className="text-secondary small mb-0">Aucune demande enregistrée.</p> : Object.entries(data.demandes_par_statut).map(([status, count]) => (
                    <div className="d-flex align-items-center justify-content-between border-bottom py-2 small" key={status}>
                      <span>{status.replaceAll('_', ' ')}</span><strong>{count}</strong>
                    </div>
                  ))}
                </Card.Body>
              </Card>
            </div>
            <div className="col-lg-6">
              <Card>
                <Card.Body>
                  <h2 className="h6 mb-3">Attributions par statut</h2>
                  {Object.entries(data.attributions_par_statut).length === 0 ? <p className="text-secondary small mb-0">Aucune attribution enregistrée.</p> : Object.entries(data.attributions_par_statut).map(([status, count]) => (
                    <div className="d-flex align-items-center justify-content-between border-bottom py-2 small" key={status}>
                      <span>{status.replaceAll('_', ' ')}</span><strong>{count}</strong>
                    </div>
                  ))}
                </Card.Body>
              </Card>
            </div>
          </div>
        </>
      ) : null}
    </section>
  )
}

function ReportsPanel() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [cardTypes, setCardTypes] = useState<CampaignCardType[]>([])
  const [structures, setStructures] = useState<{ id: number; nom: string }[]>([])
  const [agents, setAgents] = useState<{ id: number; email: string; first_name: string; last_name: string }[]>([])
  const [filters, setFilters] = useState({
    campagne: '',
    type_carte: '',
    structure: '',
    statut: '',
    source: '',
    agent: '',
    date_debut: '',
    date_fin: '',
  })
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAll<Campaign>('/campagnes/'),
      fetchAll<CampaignCardType>('/types-cartes/'),
      fetchAll<{ id: number; nom: string }>('/structures/'),
      fetchAll<{ id: number; email: string; first_name: string; last_name: string }>('/users/?role=AGENT'),
    ]).then(([campaignItems, cardTypeItems, structureItems, agentItems]) => {
      if (active) {
        setCampaigns(campaignItems)
        setCardTypes(cardTypeItems)
        setStructures(structureItems)
        setAgents(agentItems)
      }
    }).catch((loadError: unknown) => {
      if (active) setError(apiErrorMessage(loadError))
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value)
    })
    apiRequest<DashboardData>(`/rapports/tableau-de-bord/${params.size ? `?${params}` : ''}`)
      .then((response) => {
        if (!response) throw new Error('Le serveur n’a pas renvoyé les rapports.')
        if (active) {
          setData(response)
          setError(null)
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(apiErrorMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [filters, refresh])

  const metrics = [
    { label: 'Personnes uniques', value: data?.total_personnes },
    { label: 'Recensements', value: data?.total_demandes },
    { label: 'Validés', value: data?.demandes_par_statut.VALIDEE ?? data?.demandes_par_statut.CONVERTIE ?? 0 },
    { label: 'À corriger', value: data?.demandes_par_statut.A_CORRIGER ?? 0 },
    { label: 'Doublons potentiels', value: data?.doublons_potentiels ?? 0 },
    { label: 'Corrections effectuées', value: data?.corrections_effectuees ?? 0 },
  ]

  async function downloadReport(format: 'pdf' | 'xlsx') {
    const params = new URLSearchParams({ format })
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value)
    })
    try {
      await downloadApiFile(`/rapports/export/?${params}`)
    } catch (downloadError) {
      setError(apiErrorMessage(downloadError))
    }
  }

  return (
    <section>
      {error && <Alert variant="danger">{error}</Alert>}
      <Card className="mb-3">
        <Card.Body>
          <div className="row g-3">
            <div className="col-md-4">
              <Form.Group controlId="report-campaign">
                <Form.Label>Campagne</Form.Label>
                <Form.Select value={filters.campagne} onChange={(event) => setFilters({ ...filters, campagne: event.target.value })}>
                  <option value="">Toutes</option>
                  {campaigns.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="report-card-type">
                <Form.Label>Type de carte</Form.Label>
                <Form.Select value={filters.type_carte} onChange={(event) => setFilters({ ...filters, type_carte: event.target.value })}>
                  <option value="">Tous</option>
                  {cardTypes.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="report-structure">
                <Form.Label>Structure</Form.Label>
                <Form.Select value={filters.structure} onChange={(event) => setFilters({ ...filters, structure: event.target.value })}>
                  <option value="">Toutes</option>
                  {structures.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="report-status">
                <Form.Label>Validation</Form.Label>
                <Form.Select value={filters.statut} onChange={(event) => setFilters({ ...filters, statut: event.target.value })}>
                  <option value="">Tous les statuts</option>
                  <option value="VALIDEE">Validée</option>
                  <option value="EN_ATTENTE_VALIDATION">En attente</option>
                  <option value="A_CORRIGER">À corriger</option>
                  <option value="REFUSEE">Rejetée</option>
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="report-source">
                <Form.Label>Source</Form.Label>
                <Form.Select value={filters.source} onChange={(event) => setFilters({ ...filters, source: event.target.value })}>
                  <option value="">Toutes</option>
                  <option value="WEB_PUBLIC">Web</option>
                  <option value="MOBILE">Mobile</option>
                  <option value="AGENT">Agent</option>
                  <option value="ADMINISTRATION">Administration</option>
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="report-agent">
                <Form.Label>Agent</Form.Label>
                <Form.Select value={filters.agent} onChange={(event) => setFilters({ ...filters, agent: event.target.value })}>
                  <option value="">Tous</option>
                  {agents.map((agent) => <option key={agent.id} value={agent.id}>{[agent.first_name, agent.last_name].filter(Boolean).join(' ') || agent.email}</option>)}
                </Form.Select>
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="report-start-date">
                <Form.Label>Du</Form.Label>
                <Form.Control type="date" value={filters.date_debut} onChange={(event) => setFilters({ ...filters, date_debut: event.target.value })} />
              </Form.Group>
            </div>
            <div className="col-md-4">
              <Form.Group controlId="report-end-date">
                <Form.Label>Au</Form.Label>
                <Form.Control type="date" min={filters.date_debut || undefined} value={filters.date_fin} onChange={(event) => setFilters({ ...filters, date_fin: event.target.value })} />
              </Form.Group>
            </div>
            <div className="col-md-4 d-flex align-items-end">
              <div className="d-flex flex-wrap gap-2">
                <Button onClick={() => setRefresh((current) => current + 1)} variant="outline-secondary">Actualiser</Button>
                <Button onClick={() => void downloadReport('pdf')} variant="outline-primary">Télécharger PDF</Button>
                <Button onClick={() => void downloadReport('xlsx')} variant="outline-primary">Télécharger Excel</Button>
              </div>
            </div>
          </div>
        </Card.Body>
      </Card>
      {loading ? <div className="text-center p-5"><Spinner animation="border" /></div> : data && (
        <>
          <div className="row g-3 mb-4">
            {metrics.map((metric) => (
              <div className="col-6 col-xl-3" key={metric.label}>
                <Card className="h-100"><Card.Body>
                  <div className="small text-secondary">{metric.label}</div>
                  <div className="h2 text-primary mt-2">{(metric.value ?? 0).toLocaleString('fr-FR')}</div>
                </Card.Body></Card>
              </div>
            ))}
          </div>
          <div className="row g-3">
            {[
              {
                title: 'Par campagne',
                items: data.recensements_par_campagne.map((item) => ({ label: item.campagne__nom ?? 'Sans campagne', value: item.nombre })),
              },
              {
                title: 'Par type de carte',
                items: data.recensements_par_type_carte.map((item) => ({ label: item.type_carte__nom, value: item.nombre })),
              },
              {
                title: 'Par source de collecte',
                items: data.recensements_par_source.map((item) => ({ label: item.source_collecte, value: item.nombre })),
              },
              {
                title: 'Par statut',
                items: Object.entries(data.demandes_par_statut).map(([statut, nombre]) => ({
                  label: statut.replaceAll('_', ' '),
                  value: nombre,
                })),
              },
              {
                title: 'Par structure',
                items: data.recensements_par_structure.map((item) => ({ label: item.personne__appartenances__structure__nom, value: item.nombre })),
              },
              {
                title: 'Activité des agents',
                items: data.recensements_par_agent.map((item) => ({
                  label: [item.agent_responsable__first_name, item.agent_responsable__last_name].filter(Boolean).join(' ') || item.agent_responsable__email,
                  value: item.nombre,
                })),
              },
            ].map((group) => (
              <div className="col-lg-4" key={group.title}>
                <Card className="h-100"><Card.Body>
                  <h2 className="h6">{group.title}</h2>
                  <ReportBarChart items={group.items} title={group.title.toLowerCase()} />
                </Card.Body></Card>
              </div>
            ))}
          </div>
          <Card className="mt-3"><Card.Body>
            <h2 className="h6">Évolution journalière</h2>
            <Table responsive size="sm">
              <thead><tr><th>Date</th><th>Recensements</th></tr></thead>
              <tbody>
                {data.evolution_journaliere.length === 0
                  ? <tr><td className="text-secondary" colSpan={2}>Aucune donnée sur la période.</td></tr>
                  : data.evolution_journaliere.map((item) => <tr key={item.date_demande}><td>{item.date_demande}</td><td>{item.nombre}</td></tr>)}
              </tbody>
            </Table>
          </Card.Body></Card>
        </>
      )}
    </section>
  )
}

function DataOperationsPanel({ role }: { role: UserRole }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [cardTypes, setCardTypes] = useState<CampaignCardType[]>([])
  const [structures, setStructures] = useState<{ id: number; nom: string }[]>([])
  const [exports, setExports] = useState<ExportRecord[]>([])
  const [profiles, setProfiles] = useState<ExportProfile[]>([])
  const [imports, setImports] = useState<ImportHistory[]>([])
  const [format, setFormat] = useState('CSV')
  const [campaign, setCampaign] = useState('')
  const [cardType, setCardType] = useState('')
  const [structure, setStructure] = useState('')
  const [exportStatus, setExportStatus] = useState('')
  const [personSearch, setPersonSearch] = useState('')
  const [personResults, setPersonResults] = useState<PersonOption[]>([])
  const [selectedPersons, setSelectedPersons] = useState<PersonOption[]>([])
  const [profile, setProfile] = useState('')
  const [profileName, setProfileName] = useState('')
  const [includeUnvalidated, setIncludeUnvalidated] = useState(false)
  const [previewExport, setPreviewExport] = useState<ExportPreview | null>(null)
  const [selectedFields, setSelectedFields] = useState<{ code: string; libelle: string }[]>([
    { code: 'identifiant_interne', libelle: 'Identifiant personne' },
    { code: 'matricule', libelle: 'Matricule' },
    { code: 'nom', libelle: 'Nom' },
    { code: 'prenoms', libelle: 'Prénoms' },
    { code: 'type_carte', libelle: 'Type de carte' },
    { code: 'numero_carte', libelle: 'Numéro' },
    { code: 'statut', libelle: 'Statut' },
  ])
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)
  const canExport = ['SUPER_ADMIN', 'ADMIN', 'RESPONSABLE_PRODUCTION'].includes(role)
  const canImport = ['SUPER_ADMIN', 'ADMIN'].includes(role)

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAll<Campaign>('/campagnes/'),
      fetchAll<CampaignCardType>('/types-cartes/'),
      fetchAll<{ id: number; nom: string }>('/structures/'),
      fetchAll<ExportRecord>('/exports/historique/'),
      fetchAll<ExportProfile>('/exports/profils/'),
      canImport
        ? apiRequest<ImportHistory[]>('/importations/personnes/').then((items) => items ?? [])
        : Promise.resolve([] as ImportHistory[]),
    ])
      .then(([campaignItems, cardTypeItems, structureItems, exportItems, profileItems, importItems]) => {
        if (active) {
          setCampaigns(campaignItems)
          setCardTypes(cardTypeItems)
          setStructures(structureItems)
          setExports(exportItems)
          setProfiles(profileItems)
          if (canImport) setImports(importItems)
          setError(null)
        }
      })
      .catch((loadError: unknown) => { if (active) setError(apiErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [canImport, refresh])

  function updateSelectedFields(
    update: (current: ExportField[]) => ExportField[],
  ) {
    setProfile('')
    setSelectedFields(update)
  }

  async function searchExportPeople() {
    const query = personSearch.trim()
    if (!query) {
      setPersonResults([])
      return
    }
    setWorking(true)
    setError(null)
    try {
      const response = requireData(await apiRequest<PageResult<PersonOption>>(
        `/personnes/?recherche=${encodeURIComponent(query)}`,
      ))
      setPersonResults(response.results)
    } catch (searchError) {
      setError(apiErrorMessage(searchError))
    } finally {
      setWorking(false)
    }
  }

  async function exportData() {
    setWorking(true)
    setError(null)
    setSuccess(null)
    const params = new URLSearchParams({ format })
    if (campaign) params.set('campagne', campaign)
    if (cardType) params.set('type_carte', cardType)
    if (structure) params.set('structure', structure)
    if (exportStatus) params.set('statut', exportStatus)
    selectedPersons.forEach((person) => params.append('personne', String(person.id)))
    if (profile) params.set('profil', profile)
    else if (selectedFields.length) params.set('champs', JSON.stringify(selectedFields))
    if (includeUnvalidated) params.set('inclure_non_valides', 'true')
    try {
      await downloadApiFile(`/exports/attributions/?${params}`)
      setSuccess('Export téléchargé.')
      setRefresh((current) => current + 1)
    } catch (exportError) {
      setError(apiErrorMessage(exportError))
    } finally {
      setWorking(false)
    }
  }

  async function loadExportPreview() {
    setWorking(true)
    setError(null)
    const params = new URLSearchParams()
    if (campaign) params.set('campagne', campaign)
    if (cardType) params.set('type_carte', cardType)
    if (structure) params.set('structure', structure)
    if (exportStatus) params.set('statut', exportStatus)
    selectedPersons.forEach((person) => params.append('personne', String(person.id)))
    if (includeUnvalidated) params.set('inclure_non_valides', 'true')
    try {
      setPreviewExport(requireData(await apiRequest<ExportPreview>(
        `/exports/apercu/?${params}`,
      )))
    } catch (previewError) {
      setError(apiErrorMessage(previewError))
    } finally {
      setWorking(false)
    }
  }

  async function saveExportProfile() {
    if (!profileName.trim()) {
      setError('Saisissez un nom pour le profil.')
      return
    }
    if (selectedFields.length === 0) {
      setError('Sélectionnez au moins un champ.')
      return
    }
    setWorking(true)
    setError(null)
    try {
      const saved = requireData(await apiRequest<ExportProfile>('/exports/profils/', {
        method: 'POST',
        body: JSON.stringify({
          nom: profileName.trim(),
          type_carte: cardType ? Number(cardType) : null,
          format_fichier: format,
          champs: selectedFields,
        }),
      }))
      setProfiles((current) => [...current, saved])
      setProfile(String(saved.id))
      setProfileName('')
      setSuccess('Profil d’export enregistré.')
    } catch (saveError) {
      setError(apiErrorMessage(saveError))
    } finally {
      setWorking(false)
    }
  }

  function chooseProfile(value: string) {
    setProfile(value)
    const selected = profiles.find((item) => item.id === Number(value))
    if (selected) {
      setSelectedFields(selected.champs.map((field) => ({ ...field })))
      setFormat(selected.format_fichier)
      setCardType(selected.type_carte ? String(selected.type_carte) : '')
    }
  }

  async function downloadTemplate() {
    setError(null)
    try {
      await downloadApiFile('/importations/personnes/modele/')
    } catch (downloadError) {
      setError(apiErrorMessage(downloadError))
    }
  }

  async function previewImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    setWorking(true)
    setError(null)
    setSuccess(null)
    try {
      const body = new FormData()
      body.set('fichier', file)
      setPreview(requireData(await apiRequest<ImportPreview>('/importations/personnes/apercu/', { method: 'POST', body })))
    } catch (previewError) {
      setError(apiErrorMessage(previewError))
    } finally {
      setWorking(false)
    }
  }

  async function confirmImport() {
    if (!preview) return
    setWorking(true)
    setError(null)
    try {
      const result = requireData(await apiRequest<{ personnes_creees: number }>(`/importations/personnes/${preview.id}/confirmer/`, { method: 'POST' }))
      setSuccess(`${result.personnes_creees} personne(s) importée(s).`)
      setPreview(null)
      setFile(null)
      setRefresh((current) => current + 1)
    } catch (confirmError) {
      setError(apiErrorMessage(confirmError))
    } finally {
      setWorking(false)
    }
  }

  return (
    <section>
      {success && <Alert dismissible onClose={() => setSuccess(null)} variant="success">{success}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
      {loading ? <div className="text-center p-4"><Spinner animation="border" /></div> : (
        <div className="row g-3">
          {canExport && (
            <div className="col-lg-6">
              <Card className="h-100">
                <Card.Body>
                  <h2 className="h6 mb-3">Exporter les données</h2>
                  <div className="row g-3">
                    <div className="col-sm-3">
                      <Form.Group controlId="export-format">
                        <Form.Label>Format</Form.Label>
                        <Form.Select onChange={(event) => setFormat(event.target.value)} value={format}>
                          <option value="CSV">CSV</option><option value="XLSX">Excel</option><option value="PDF">PDF</option><option value="ZIP">ZIP avec photos</option>
                        </Form.Select>
                      </Form.Group>
                    </div>
                    <div className="col-sm-3">
                      <Form.Group controlId="export-campaign">
                        <Form.Label>Campagne</Form.Label>
                        <Form.Select onChange={(event) => {
                          setCampaign(event.target.value)
                          setPreviewExport(null)
                        }} value={campaign}>
                          <option value="">Toutes</option>
                          {campaigns.map((item) => <option key={item.id} value={item.id}>{item.reference}</option>)}
                        </Form.Select>
                      </Form.Group>
                    </div>
                    <div className="col-sm-3">
                      <Form.Group controlId="export-card-type">
                        <Form.Label>Type de carte</Form.Label>
                        <Form.Select onChange={(event) => {
                          setCardType(event.target.value)
                          setProfile('')
                          setSelectedFields((current) => current.filter((field) => !field.code.startsWith('champ:')))
                          setPreviewExport(null)
                        }} value={cardType}>
                          <option value="">Tous</option>
                          {cardTypes.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                        </Form.Select>
                      </Form.Group>
                    </div>
                    <div className="col-sm-3">
                      <Form.Group controlId="export-structure">
                        <Form.Label>Structure</Form.Label>
                        <Form.Select onChange={(event) => {
                          setStructure(event.target.value)
                          setPreviewExport(null)
                        }} value={structure}>
                          <option value="">Toutes</option>
                          {structures.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                        </Form.Select>
                      </Form.Group>
                    </div>
                    <div className="col-sm-3">
                      <Form.Group controlId="export-status">
                        <Form.Label>État de la carte</Form.Label>
                        <Form.Select onChange={(event) => {
                          setExportStatus(event.target.value)
                          setPreviewExport(null)
                        }} value={exportStatus}>
                          <option value="">Tous les états exportables</option>
                          {exportStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </Form.Select>
                      </Form.Group>
                    </div>
                    <div className="col-sm-3">
                      <Form.Group controlId="export-profile">
                        <Form.Label>Profil</Form.Label>
                        <Form.Select onChange={(event) => chooseProfile(event.target.value)} value={profile}>
                          <option value="">Champs personnalisés</option>
                          {profiles.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                        </Form.Select>
                      </Form.Group>
                    </div>
                  </div>
                  <div className="mt-3 rounded border p-3">
                    <Form.Label htmlFor="export-person-search">Limiter à des personnes</Form.Label>
                    <div className="d-flex gap-2">
                      <Form.Control
                        id="export-person-search"
                        onChange={(event) => setPersonSearch(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            void searchExportPeople()
                          }
                        }}
                        placeholder="Nom, matricule ou identifiant interne…"
                        value={personSearch}
                      />
                      <Button disabled={working || !personSearch.trim()} onClick={() => void searchExportPeople()} variant="outline-secondary">
                        Rechercher
                      </Button>
                    </div>
                    {personResults.length > 0 && (
                      <div className="mt-2">
                        {personResults.map((person) => {
                          const checked = selectedPersons.some((item) => item.id === person.id)
                          return (
                            <Form.Check
                              checked={checked}
                              id={`export-person-${person.id}`}
                              key={person.id}
                              label={`${person.prenoms} ${person.nom} · ${person.identifiant_interne}`}
                              onChange={(event) => {
                                setSelectedPersons((current) =>
                                  event.target.checked
                                    ? [...current, person]
                                    : current.filter((item) => item.id !== person.id),
                                )
                                setPreviewExport(null)
                              }}
                            />
                          )
                        })}
                      </div>
                    )}
                    {selectedPersons.length > 0 && (
                      <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                        <span className="small text-secondary">{selectedPersons.length} personne(s) sélectionnée(s)</span>
                        <Button onClick={() => {
                          setSelectedPersons([])
                          setPreviewExport(null)
                        }} size="sm" variant="link">Effacer la sélection</Button>
                      </div>
                    )}
                  </div>
                  <div className="mt-3 rounded border p-3">
                    <div className="d-flex justify-content-between align-items-center gap-2">
                      <strong className="small">Colonnes de l’export</strong>
                      <span className="small text-secondary">{selectedFields.length} sélectionnée(s)</span>
                    </div>
                    <div className="row mt-2">
                      {[
                        { code: 'reference', libelle: 'Référence' },
                        { code: 'identifiant_interne', libelle: 'Identifiant personne' },
                        { code: 'matricule', libelle: 'Matricule' },
                        { code: 'nom', libelle: 'Nom' },
                        { code: 'prenoms', libelle: 'Prénoms' },
                        { code: 'type_carte', libelle: 'Type de carte' },
                        { code: 'numero_carte', libelle: 'Numéro' },
                        { code: 'statut', libelle: 'Statut' },
                        { code: 'date_debut_validite', libelle: 'Début validité' },
                        { code: 'date_fin_validite', libelle: 'Fin validité' },
                        { code: 'photo', libelle: 'Photo' },
                        ...(cardTypes.find((item) => item.id === Number(cardType))?.champs
                          .filter((field) => field.actif && field.visible_export)
                          .map((field: CardField) => ({
                            code: `champ:${field.code}`,
                            libelle: field.libelle,
                          })) ?? []),
                      ].map((field) => {
                        const checked = selectedFields.some((item) => item.code === field.code)
                        return (
                          <div className="col-6 col-md-4" key={field.code}>
                            <Form.Check
                              checked={checked}
                              id={`export-field-${field.code}`}
                              label={field.libelle}
                              onChange={(event) => updateSelectedFields((current) =>
                                event.target.checked
                                  ? [...current, field]
                                  : current.filter((item) => item.code !== field.code),
                              )}
                            />
                          </div>
                        )
                      })}
                    </div>
                    {selectedFields.map((field, index) => (
                      <div className="d-flex align-items-center gap-2 mt-2" key={field.code}>
                        <Form.Control
                          aria-label={`Nom de colonne ${field.code}`}
                          onChange={(event) => updateSelectedFields((current) => current.map((item) =>
                            item.code === field.code ? { ...item, libelle: event.target.value } : item,
                          ))}
                          size="sm"
                          value={field.libelle}
                        />
                        <Button
                          aria-label={`Déplacer ${field.libelle} vers le haut`}
                          disabled={index === 0}
                          onClick={() => updateSelectedFields((current) => {
                            const next = [...current]
                            ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
                            return next
                          })}
                          size="sm"
                          variant="outline-secondary"
                        >
                          ↑
                        </Button>
                        <Button
                          aria-label={`Déplacer ${field.libelle} vers le bas`}
                          disabled={index === selectedFields.length - 1}
                          onClick={() => updateSelectedFields((current) => {
                            const next = [...current]
                            ;[next[index], next[index + 1]] = [next[index + 1], next[index]]
                            return next
                          })}
                          size="sm"
                          variant="outline-secondary"
                        >
                          ↓
                        </Button>
                      </div>
                    ))}
                    <div className="row align-items-end g-2 mt-2">
                      <div className="col-md-8">
                        <Form.Group controlId="export-profile-name">
                          <Form.Label>Enregistrer les colonnes comme profil</Form.Label>
                          <Form.Control
                            maxLength={100}
                            onChange={(event) => setProfileName(event.target.value)}
                            placeholder="Ex. Carte étudiante - impression"
                            value={profileName}
                          />
                        </Form.Group>
                      </div>
                      <div className="col-md-4">
                        <Button disabled={working || !profileName.trim() || !selectedFields.length} onClick={() => void saveExportProfile()} size="sm" variant="outline-primary">
                          Enregistrer le profil
                        </Button>
                      </div>
                    </div>
                  </div>
                  <Form.Check
                    className="mt-3"
                    checked={includeUnvalidated}
                    id="export-include-unvalidated"
                    label="Inclure les dossiers non validés (dérogation)"
                    onChange={(event) => {
                      setIncludeUnvalidated(event.target.checked)
                      setPreviewExport(null)
                    }}
                  />
                  {includeUnvalidated && <Alert className="mt-2 mb-0" variant="warning">Les dossiers non validés seront inclus dans ce fichier.</Alert>}
                  <Button className="mt-3 me-2" disabled={working} onClick={() => void loadExportPreview()} variant="outline-primary">
                    Aperçu des données
                  </Button>
                  <Button className="mt-3" disabled={working || selectedFields.length === 0} onClick={() => void exportData()}>
                    {working ? <Spinner animation="border" size="sm" /> : <><i aria-hidden="true" className="bi bi-download me-2" />Télécharger l’export</>}
                  </Button>
                  {previewExport && (
                    <>
                    <div className="row g-2 mt-2">
                      {[
                        ['Personnes sélectionnées', previewExport.nombre_selectionne],
                        ['Dossiers validés', previewExport.nombre_dossiers_valides],
                        ['Photos disponibles', previewExport.photographies_disponibles],
                        ['Photos manquantes', previewExport.photographies_manquantes],
                        ['Dossiers incomplets', previewExport.dossiers_incomplets],
                        ['Doublons potentiels', previewExport.doublons_potentiels],
                      ].map(([label, count]) => (
                        <div className="col-6 col-md-4" key={label}>
                          <div className="rounded border p-2 small">
                            <span className="text-secondary">{label}</span>
                            <strong className="d-block">{Number(count).toLocaleString('fr-FR')}</strong>
                          </div>
                        </div>
                      ))}
                    </div>
                    {previewExport.anomalies.length > 0 && (
                      <Alert className="mt-3 mb-0" variant="warning">
                        <strong>Anomalies détectées</strong>
                        <ul className="mb-0 mt-2">
                          {previewExport.anomalies.slice(0, 10).map((anomaly, index) => (
                            <li key={`${anomaly.reference}-${anomaly.type}-${index}`}>
                              {anomaly.type.replaceAll('_', ' ')} · {anomaly.reference} · {anomaly.identifiant_interne} — {anomaly.details}
                            </li>
                          ))}
                        </ul>
                        {previewExport.anomalies_limitees && <small className="d-block mt-2">La liste est limitée aux 50 premières anomalies.</small>}
                      </Alert>
                    )}
                    </>
                  )}
                  <h3 className="h6 mt-4">Historique des exports</h3>
                  <Table responsive size="sm">
                    <thead><tr><th>Référence</th><th>Format</th><th>Lignes</th><th>Critères</th><th>Date</th></tr></thead>
                    <tbody>
                      {exports.slice(0, 5).map((item) => {
                        const criteria = Object.entries(item.criteres ?? {})
                          .filter(([, value]) => value !== null && value !== undefined && value !== false && (!Array.isArray(value) || value.length > 0))
                          .map(([key, value]) => `${key.replaceAll('_', ' ')}: ${Array.isArray(value) ? value.join(', ') : String(value)}`)
                          .join(' · ')
                        return (
                          <tr key={item.id}>
                            <td>{item.reference}</td>
                            <td>{item.format_fichier}</td>
                            <td>{item.nombre_lignes}</td>
                            <td>{criteria || 'Aucun filtre'}</td>
                            <td>{new Date(item.cree_le).toLocaleDateString('fr-FR')}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </div>
          )}
          {canImport && (
            <div className="col-lg-6">
              <Card className="h-100">
                <Card.Body>
                  <h2 className="h6 mb-2">Importer des personnes</h2>
                  <p className="small text-secondary">Téléchargez le modèle Excel, chargez le fichier, vérifiez l’aperçu puis confirmez l’import.</p>
                  <Button className="mb-3" onClick={() => void downloadTemplate()} size="sm" variant="outline-primary"><i aria-hidden="true" className="bi bi-file-earmark-arrow-down me-2" />Télécharger le modèle</Button>
                  <Form onSubmit={previewImport}>
                    <Form.Group className="mb-3" controlId="people-import-file">
                      <Form.Label>Fichier Excel (.xlsx)</Form.Label>
                      <Form.Control accept=".xlsx" onChange={(event) => { if (event.target instanceof HTMLInputElement) setFile(event.target.files?.[0] ?? null) }} required type="file" />
                    </Form.Group>
                    <Button disabled={working || !file} type="submit" variant="outline-primary">{working ? <Spinner animation="border" size="sm" /> : 'Analyser le fichier'}</Button>
                  </Form>
                  {preview && (
                    <div className="mt-3 rounded border p-3">
                      <div className="d-flex justify-content-between gap-2">
                        <strong className="small">{preview.fichier} · {preview.nombre_lignes} ligne(s)</strong>
                        {preview.confirmation_possible && <Badge bg="success-subtle" text="success">Prêt</Badge>}
                      </div>
                      {preview.erreurs.length > 0 && <Alert className="mt-2 mb-2" variant="danger"><strong>{preview.erreurs.length} erreur(s)</strong><ul className="mb-0 mt-1">{preview.erreurs.slice(0, 5).map((item, index) => <li key={`${item.ligne}-${index}`}>Ligne {item.ligne}: {item.message}</li>)}</ul></Alert>}
                      {preview.avertissements.length > 0 && <Alert className="mt-2 mb-2" variant="warning"><strong>{preview.avertissements.length} avertissement(s)</strong><ul className="mb-0 mt-1">{preview.avertissements.slice(0, 5).map((item, index) => <li key={`${item.ligne}-${index}`}>Ligne {item.ligne}: {item.message}</li>)}</ul></Alert>}
                      <Button disabled={!preview.confirmation_possible || working} onClick={() => void confirmImport()} size="sm">Confirmer l’importation</Button>
                    </div>
                  )}
                  <h3 className="h6 mt-4">Importations récentes</h3>
                  <Table responsive size="sm">
                    <thead><tr><th>Fichier</th><th>Statut</th><th>Date</th></tr></thead>
                    <tbody>{imports.slice(0, 5).map((item) => <tr key={item.id}><td>{item.fichier_source}</td><td>{item.statut}</td><td>{new Date(item.cree_le).toLocaleDateString('fr-FR')}</td></tr>)}</tbody>
                  </Table>
                </Card.Body>
              </Card>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function NotificationsPanel() {
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    fetchAll<Notification>('/notifications/')
      .then((results) => { if (active) { setItems(results); setError(null) } })
      .catch((loadError: unknown) => { if (active) setError(apiErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  async function markAsRead(item: Notification) {
    setError(null)
    try {
      requireData(await apiRequest(`/notifications/${item.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ lue: true }),
      }))
      setRefresh((current) => current + 1)
    } catch (updateError) {
      setError(apiErrorMessage(updateError))
    }
  }

  return (
    <section>
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="reference-table-wrap">
        <Table className="reference-table" hover responsive>
          <thead><tr><th>Notification</th><th>Date</th><th>État</th><th /></tr></thead>
          <tbody>
            {loading ? <tr><td className="table-state" colSpan={4}><Spinner animation="border" size="sm" /> Chargement…</td></tr>
              : items.length === 0 ? <tr><td className="table-state" colSpan={4}>Aucune notification.</td></tr>
                : items.map((item) => (
                  <tr key={item.id}>
                    <td><div className="table-primary-text">{item.titre}</div><div className="table-secondary-text">{item.message}</div></td>
                    <td>{new Date(item.cree_le).toLocaleString('fr-FR')}</td>
                    <td><Badge bg={item.lue ? 'light' : 'primary'}>{item.lue ? 'Lue' : 'Non lue'}</Badge></td>
                    <td className="text-end">
                      <div className="d-flex justify-content-end gap-2">
                        {item.lien && <Link className="btn btn-sm btn-outline-primary" to={item.lien}>Ouvrir</Link>}
                        {!item.lue && <Button onClick={() => void markAsRead(item)} size="sm" variant="outline-secondary">Marquer lue</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
          </tbody>
        </Table>
      </div>
    </section>
  )
}

function UserModal({
  item,
  onHide,
  onSaved,
}: {
  item: AuthUser | null
  onHide: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState(() => ({
    email: item?.email ?? '',
    password: '',
    first_name: item?.first_name ?? '',
    last_name: item?.last_name ?? '',
    telephone: item?.telephone ?? '',
    role: item?.role ?? ('AGENT' as UserRole),
    account_status: item?.account_status ?? ('ACTIVE' as AuthUser['account_status']),
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const { password, account_status, ...profile } = form
      requireData(await apiRequest(
        item ? `/users/${item.id}/` : '/users/',
        {
          method: item ? 'PATCH' : 'POST',
          body: JSON.stringify(item ? { ...profile, account_status } : { ...profile, password }),
        },
      ))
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
        <Modal.Header closeButton><Modal.Title>{item ? 'Modifier le compte' : 'Nouveau compte'}</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <div className="row g-3">
            <div className="col-12"><Form.Group controlId="user-email"><Form.Label>E-mail *</Form.Label><Form.Control autoComplete="email" onChange={(event) => setForm({ ...form, email: event.target.value })} required type="email" value={form.email} /></Form.Group></div>
            {!item && <div className="col-12"><Form.Group controlId="user-password"><Form.Label>Mot de passe temporaire *</Form.Label><Form.Control autoComplete="new-password" onChange={(event) => setForm({ ...form, password: event.target.value })} required type="password" value={form.password} /></Form.Group></div>}
            <div className="col-md-6"><Form.Group controlId="user-first-name"><Form.Label>Prénom</Form.Label><Form.Control onChange={(event) => setForm({ ...form, first_name: event.target.value })} value={form.first_name} /></Form.Group></div>
            <div className="col-md-6"><Form.Group controlId="user-last-name"><Form.Label>Nom</Form.Label><Form.Control onChange={(event) => setForm({ ...form, last_name: event.target.value })} value={form.last_name} /></Form.Group></div>
            <div className="col-md-6"><Form.Group controlId="user-phone"><Form.Label>Téléphone</Form.Label><Form.Control onChange={(event) => setForm({ ...form, telephone: event.target.value })} value={form.telephone} /></Form.Group></div>
            <div className="col-md-6"><Form.Group controlId="user-role"><Form.Label>Rôle *</Form.Label><Form.Select onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })} value={form.role}>{userRoles.map((role) => <option key={role} value={role}>{role}</option>)}</Form.Select></Form.Group></div>
            {item && <div className="col-md-6"><Form.Group controlId="user-account-status"><Form.Label>Statut du compte *</Form.Label><Form.Select onChange={(event) => setForm({ ...form, account_status: event.target.value as AuthUser['account_status'] })} value={form.account_status}><option value="ACTIVE">Actif</option><option value="INACTIVE">Inactif</option><option value="SUSPENDED">Suspendu</option><option value="DISABLED">Désactivé</option></Form.Select></Form.Group></div>}
          </div>
        </Modal.Body>
        <Modal.Footer><Button onClick={onHide} variant="outline-secondary">Annuler</Button><Button disabled={saving} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Créer le compte'}</Button></Modal.Footer>
      </Form>
    </Modal>
  )
}

function ResetPasswordModal({
  user,
  onHide,
  onSaved,
}: {
  user: AuthUser
  onHide: () => void
  onSaved: () => void
}) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmation) {
      setError('Les deux mots de passe ne correspondent pas.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      requireData(await apiRequest(`/users/${user.id}/reset-password/`, {
        method: 'POST',
        body: JSON.stringify({ password }),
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
        <Modal.Header closeButton>
          <Modal.Title>Réinitialiser le mot de passe</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <p>
            Compte concerné : <strong>{user.email}</strong>. Choisissez un mot de passe temporaire
            et transmettez-le à l’utilisateur par un canal distinct.
          </p>
          <Form.Group className="mb-3" controlId="reset-user-password">
            <Form.Label>Nouveau mot de passe temporaire *</Form.Label>
            <Form.Control
              autoComplete="new-password"
              minLength={10}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </Form.Group>
          <Form.Group controlId="reset-user-password-confirmation">
            <Form.Label>Confirmer le mot de passe *</Form.Label>
            <Form.Control
              autoComplete="new-password"
              minLength={10}
              onChange={(event) => setConfirmation(event.target.value)}
              required
              type="password"
              value={confirmation}
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onHide} variant="outline-secondary">Annuler</Button>
          <Button disabled={saving} type="submit">
            {saving ? <Spinner animation="border" size="sm" /> : 'Réinitialiser'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}

function ParameterModal({ item, onHide, onSaved }: { item: SystemParameter | null; onHide: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ cle: item?.cle ?? '', description: item?.description ?? '', valeur: JSON.stringify(item?.valeur ?? {}, null, 2) })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      let value: unknown
      try { value = JSON.parse(form.valeur) } catch { throw new Error('La valeur doit être un JSON valide.') }
      requireData(await apiRequest(item ? `/parametres/${item.id}/` : '/parametres/', {
        method: item ? 'PATCH' : 'POST',
        body: JSON.stringify({ cle: form.cle, description: form.description, valeur: value }),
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
        <Modal.Header closeButton><Modal.Title>{item ? 'Modifier le paramètre' : 'Nouveau paramètre'}</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3" controlId="parameter-key"><Form.Label>Clé *</Form.Label><Form.Control disabled={Boolean(item)} maxLength={100} onChange={(event) => setForm({ ...form, cle: event.target.value })} pattern="[a-z0-9-]+" required value={form.cle} /></Form.Group>
          <Form.Group className="mb-3" controlId="parameter-description"><Form.Label>Description</Form.Label><Form.Control maxLength={300} onChange={(event) => setForm({ ...form, description: event.target.value })} value={form.description} /></Form.Group>
          <Form.Group controlId="parameter-value"><Form.Label>Valeur JSON *</Form.Label><Form.Control as="textarea" onChange={(event) => setForm({ ...form, valeur: event.target.value })} required rows={7} value={form.valeur} /></Form.Group>
        </Modal.Body>
        <Modal.Footer><Button onClick={onHide} variant="outline-secondary">Annuler</Button><Button disabled={saving} type="submit">{saving ? <Spinner animation="border" size="sm" /> : 'Enregistrer'}</Button></Modal.Footer>
      </Form>
    </Modal>
  )
}

function AdministrationPanel({ role }: { role: UserRole }) {
  const [users, setUsers] = useState<AuthUser[]>([])
  const [parameters, setParameters] = useState<SystemParameter[]>([])
  const [journal, setJournal] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [userModal, setUserModal] = useState(false)
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null)
  const [resettingUser, setResettingUser] = useState<AuthUser | null>(null)
  const [parameterModal, setParameterModal] = useState(false)
  const [parameterToEdit, setParameterToEdit] = useState<SystemParameter | null>(null)
  const canManageUsers = role === 'SUPER_ADMIN'
  const canReadJournal = ['SUPER_ADMIN', 'ADMIN'].includes(role)
  const canManageParameters = role === 'SUPER_ADMIN'

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAll<SystemParameter>('/parametres/'),
      canManageUsers ? fetchAll<AuthUser>('/users/') : Promise.resolve([] as AuthUser[]),
      canReadJournal ? fetchAll<ActivityLog>('/journal/') : Promise.resolve([] as ActivityLog[]),
    ])
      .then(([parameterItems, userItems, journalItems]) => {
        if (active) {
          setParameters(parameterItems)
          if (canManageUsers) setUsers(userItems)
          if (canReadJournal) setJournal(journalItems)
          setError(null)
        }
      })
      .catch((loadError: unknown) => { if (active) setError(apiErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [canManageUsers, canReadJournal, refresh])

  function saved(message: string) {
    setUserModal(false)
    setEditingUser(null)
    setParameterModal(false)
    setParameterToEdit(null)
    setSuccess(message)
    setLoading(true)
    setRefresh((current) => current + 1)
  }

  async function disableUser(user: AuthUser) {
    if (!window.confirm(`Désactiver le compte ${user.email} ?`)) return
    setError(null)
    try {
      await apiRequest(`/users/${user.id}/`, { method: 'DELETE' })
      saved('Compte désactivé.')
    } catch (disableError) {
      setError(apiErrorMessage(disableError))
    }
  }

  return (
    <section>
      {success && <Alert dismissible onClose={() => setSuccess(null)} variant="success">{success}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
      {loading ? <div className="text-center p-4"><Spinner animation="border" /></div> : (
        <>
          {canManageUsers && (
            <div className="mb-4">
              <div className="reference-tab-heading d-flex justify-content-between align-items-center">
                <div><h2>Comptes utilisateurs</h2><p>Le backend réserve la gestion des comptes aux super administrateurs.</p></div>
                <Button onClick={() => setUserModal(true)}><i aria-hidden="true" className="bi bi-person-plus me-2" />Nouveau compte</Button>
              </div>
              <div className="reference-table-wrap">
                <Table className="reference-table" hover responsive>
                  <thead><tr><th>Compte</th><th>Rôle</th><th>Statut</th><th /></tr></thead>
                  <tbody>{users.map((user) => <tr key={user.id}><td><div className="table-primary-text">{[user.first_name, user.last_name].filter(Boolean).join(' ') || user.email}</div><div className="table-secondary-text">{user.email}</div></td><td>{user.role}</td><td>{user.account_status}</td><td className="text-end"><div className="d-flex justify-content-end gap-2"><Button aria-label={`Modifier le compte ${user.email}`} onClick={() => { setEditingUser(user); setUserModal(true) }} size="sm" variant="outline-secondary"><i aria-hidden="true" className="bi bi-pencil" /></Button><Button aria-label={`Réinitialiser le mot de passe de ${user.email}`} onClick={() => setResettingUser(user)} size="sm" variant="outline-primary"><i aria-hidden="true" className="bi bi-key" /></Button>{user.account_status !== 'DISABLED' && <Button onClick={() => void disableUser(user)} size="sm" variant="outline-danger">Désactiver</Button>}</div></td></tr>)}</tbody>
                </Table>
              </div>
            </div>
          )}
          <div className="mb-4">
            <div className="reference-tab-heading d-flex justify-content-between align-items-center">
              <div><h2>Paramètres système</h2><p>{canManageParameters ? 'Paramètres modifiables par le super administrateur.' : 'Consultation des paramètres système.'}</p></div>
              {canManageParameters && <Button onClick={() => { setParameterToEdit(null); setParameterModal(true) }} variant="outline-primary">Ajouter un paramètre</Button>}
            </div>
            <div className="reference-table-wrap">
              <Table className="reference-table" hover responsive>
                <thead><tr><th>Clé</th><th>Description</th><th>Valeur</th><th>Modifié le</th><th /></tr></thead>
                <tbody>{parameters.length === 0 ? <tr><td className="table-state" colSpan={5}>Aucun paramètre configuré.</td></tr> : parameters.map((item) => <tr key={item.id}><td className="table-code">{item.cle}</td><td>{item.description || '—'}</td><td><code>{JSON.stringify(item.valeur)}</code></td><td>{new Date(item.modifie_le).toLocaleString('fr-FR')}</td><td className="text-end">{canManageParameters && <Button aria-label={`Modifier ${item.cle}`} onClick={() => { setParameterToEdit(item); setParameterModal(true) }} size="sm" variant="outline-secondary"><i aria-hidden="true" className="bi bi-pencil" /></Button>}</td></tr>)}</tbody>
              </Table>
            </div>
          </div>
          {canReadJournal && (
            <div>
              <div className="reference-tab-heading"><h2>Journal d’activité</h2><p>Requêtes enregistrées par le middleware d’audit.</p></div>
              <div className="reference-table-wrap">
                <Table className="reference-table" hover responsive>
                  <thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Chemin</th><th>Réponse</th><th>IP</th></tr></thead>
                  <tbody>{journal.slice(0, 50).map((item) => <tr key={item.id}><td>{new Date(item.cree_le).toLocaleString('fr-FR')}</td><td>{item.utilisateur ? `Compte #${item.utilisateur}` : 'Anonyme'}</td><td>{item.action}</td><td className="table-code">{item.chemin}</td><td>{item.code_reponse}</td><td>{item.adresse_ip ?? '—'}</td></tr>)}</tbody>
                </Table>
              </div>
            </div>
          )}
        </>
      )}
      {userModal && <UserModal item={editingUser} onHide={() => { setUserModal(false); setEditingUser(null) }} onSaved={() => saved(editingUser ? 'Compte mis à jour.' : 'Compte créé.')} />}
      {resettingUser && (
        <ResetPasswordModal
          onHide={() => setResettingUser(null)}
          onSaved={() => {
            setResettingUser(null)
            saved('Mot de passe réinitialisé. Transmettez le mot de passe temporaire par un canal sécurisé.')
          }}
          user={resettingUser}
        />
      )}
      {parameterModal && <ParameterModal item={parameterToEdit} onHide={() => setParameterModal(false)} onSaved={() => saved('Paramètre enregistré.')} />}
    </section>
  )
}

export function PilotagePage({ initialTab }: { initialTab?: 'tableau' | 'donnees' | 'notifications' | 'administration' | 'rapports' } = {}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const currentRole = user?.role ?? 'AGENT'
  const activeTab = searchParams.get('onglet') ?? initialTab ?? 'tableau'
  const allowedTabs = ['tableau', 'donnees', 'notifications', 'administration', 'rapports']
  const selectedTab = allowedTabs.includes(activeTab) ? activeTab : 'tableau'
  const standaloneTitle = initialTab === 'donnees'
    ? 'Exportations'
    : initialTab === 'tableau' || initialTab === 'rapports'
      ? 'Rapports'
      : 'Pilotage et administration'
  const standaloneDescription = initialTab === 'donnees'
    ? 'Préparez les données et photographies destinées à l’impression des cartes.'
    : initialTab === 'tableau'
      ? 'Consultez les statistiques détaillées à partir des données centralisées.'
      : 'Suivez l’activité, consultez les rapports, gérez les imports et exports, les notifications et l’administration.'

  return (
    <div className="page-content">
      <PageHeading
        description={standaloneDescription}
        title={standaloneTitle}
      />
      {!initialTab && (
        <Nav activeKey={selectedTab} className="reference-tabs" onSelect={(key) => setSearchParams(key === 'tableau' ? {} : { onglet: key ?? 'tableau' })} variant="tabs">
          <Nav.Item><Nav.Link eventKey="tableau">Tableau de bord</Nav.Link></Nav.Item>
          <Nav.Item><Nav.Link eventKey="donnees">Imports et exports</Nav.Link></Nav.Item>
          <Nav.Item><Nav.Link eventKey="notifications">Notifications</Nav.Link></Nav.Item>
          {['SUPER_ADMIN', 'ADMIN', 'RESPONSABLE_PRODUCTION'].includes(currentRole) && <Nav.Item><Nav.Link eventKey="administration">Administration</Nav.Link></Nav.Item>}
        </Nav>
      )}
      <div className="reference-tab-content">
        {selectedTab === 'donnees' ? <DataOperationsPanel role={currentRole} />
          : selectedTab === 'notifications' ? <NotificationsPanel />
            : selectedTab === 'administration' ? <AdministrationPanel role={currentRole} />
              : selectedTab === 'rapports' ? <ReportsPanel />
                : <DashboardPanel />}
      </div>
    </div>
  )
}
