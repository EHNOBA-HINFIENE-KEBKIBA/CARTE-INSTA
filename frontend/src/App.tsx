
import { useEffect, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  Nav,
  Navbar,
  Offcanvas,
} from 'react-bootstrap'
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
} from 'react-router-dom'

import { HomePage } from './features/auth/HomePage'
import { LoginPage } from './features/auth/LoginPage'
import { RequireAuth } from './features/auth/RequireAuth'
import { useAuth } from './features/auth/useAuth'
import { roleLabels, type UserRole } from './features/auth/types'

import { StructuresPage } from './features/referentiels/StructuresPage'
import { TypesCartesPage } from './features/referentiels/TypesCartesPage'

import { CampagnesPage } from './features/cycle/CampagnesPage'
import { DemandesPage } from './features/cycle/DemandesPage'
import { PublicCampaignPage } from './features/cycle/PublicCampaignPage'

import { ValidationPage } from './features/validation/ValidationPage'

import { PilotagePage } from './features/pilotage/PilotagePage'
import { VueCentraliseePage } from './features/pilotage/VueCentraliseePage'
import { ProductionPage } from './features/production/ProductionPage'
import { DelivrancePage } from './features/production/DelivrancePage'

import { apiRequest } from './shared/api/client'

import './App.css'

// ======================================================
// 1. DÉFINITION DES RÔLES
// ======================================================

const allRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'AGENT',
  'CONTROLEUR',
  'RESPONSABLE_VALIDATION',
  'RESPONSABLE_PRODUCTION',
  'AGENT_DELIVRANCE',
]

const administrationRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
]

// Consultation des structures
const structureViewRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'AGENT',
  'CONTROLEUR',
]

// Gestion des campagnes et collecte
const campaignRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'AGENT',
  'CONTROLEUR',
  'RESPONSABLE_VALIDATION',
]

// Validation des demandes
const validationRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'CONTROLEUR',
  'RESPONSABLE_VALIDATION',
]

// Consultation des rapports
const reportRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'CONTROLEUR',
  'RESPONSABLE_PRODUCTION',
]

// Exportation des données
const exportRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'RESPONSABLE_PRODUCTION',
]
const productionRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'RESPONSABLE_PRODUCTION',
]
const deliveryRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'AGENT_DELIVRANCE',
]

// ======================================================
// 2. CONFIGURATION DE LA NAVIGATION
// ======================================================

type NavigationItem = {
  label: string
  icon: string
  to: string
  roles: UserRole[]
  active?: boolean
}

type NavigationSection = {
  title: string
  items: NavigationItem[]
}

const navigationSections: NavigationSection[] = [
  {
    title: 'VUE D’ENSEMBLE',
    items: [
      {
        label: 'Tableau de bord',
        icon: 'bi-grid-1x2-fill',
        to: '/tableau-de-bord',
        roles: allRoles,
        active: true,
      },
    ],
  },

  {
    title: 'PRÉPARATION',
    items: [
      {
        label: 'Structures',
        icon: 'bi-diagram-3',
        to: '/structures',
        roles: structureViewRoles,
      },
      {
        label: 'Types de cartes',
        icon: 'bi-credit-card-2-front',
        to: '/types-cartes',
        roles: administrationRoles,
      },
      {
        label: 'Campagnes',
        icon: 'bi-megaphone',
        to: '/campagnes',
        roles: campaignRoles,
      },
    ],
  },

  {
    title: 'COLLECTE DES DONNÉES',
    items: [
      {
        label: 'Recensement',
        icon: 'bi-person-lines-fill',
        to: '/recensement',
        roles: campaignRoles,
      },
    ],
  },

  {
    title: 'CONTRÔLE ET VALIDATION',
    items: [
      {
        label: 'Validation',
        icon: 'bi-clipboard-check',
        to: '/validation',
        roles: validationRoles,
      },
    ],
  },

  {
    title: 'EXPLOITATION DES DONNÉES',
    items: [
      {
        label: 'Vue centralisée',
        icon: 'bi-diagram-2',
        to: '/vue-centralisee',
        roles: campaignRoles,
      },
      {
        label: 'Rapports',
        icon: 'bi-bar-chart-line',
        to: '/rapports',
        roles: reportRoles,
      },
      {
        label: 'Exportations',
        icon: 'bi-download',
        to: '/exportations',
        roles: exportRoles,
      },
      {
        label: 'Impression',
        icon: 'bi-printer',
        to: '/production',
        roles: productionRoles,
      },
      {
        label: 'Délivrance',
        icon: 'bi-box-arrow-up-right',
        to: '/delivrance',
        roles: deliveryRoles,
      },
    ],
  },

  {
    title: 'ADMINISTRATION',
    items: [
      {
        label: 'Utilisateurs et agents',
        icon: 'bi-people',
        to: '/pilotage?onglet=administration',
        roles: administrationRoles,
      },
      {
        label: 'Paramètres',
        icon: 'bi-gear',
        to: '/pilotage?onglet=administration',
        roles: administrationRoles,
      },
    ],
  },
]

// ======================================================
// 3. COMPOSANT DE NAVIGATION
// ======================================================

function NavigationContent({
  role,
  onNavigate,
}: {
  role: UserRole
  onNavigate?: () => void
}) {
  return (
    <Nav className="flex-column app-navigation">
      {navigationSections.map((section) => {
        const visibleItems = section.items.filter((item) =>
          item.roles.includes(role),
        )

        if (visibleItems.length === 0) {
          return null
        }

        return (
          <div className="navigation-section" key={section.title}>
            <div className="navigation-heading">
              {section.title}
            </div>

            {visibleItems.map((item) => (
              <Nav.Link
                as={NavLink}
                className="navigation-link"
                end={item.active}
                key={item.label}
                onClick={onNavigate}
                to={item.to}
              >
                <i
                  aria-hidden="true"
                  className={`bi ${item.icon}`}
                />
                <span>{item.label}</span>
              </Nav.Link>
            ))}
          </div>
        )
      })}
    </Nav>
  )
}

// ======================================================
// 4. DONNÉES DU TABLEAU DE BORD
// ======================================================

type DashboardData = {
  total_personnes: number
  total_demandes: number
  total_attributions: number
  campagnes_par_statut: Record<string, number>
  demandes_par_statut: Record<string, number>
}

// ======================================================
// 5. PAGE TABLEAU DE BORD
// ======================================================

function DashboardPage() {
  const { user } = useAuth()

  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const firstName = user?.first_name?.trim()

  const isAdministrator =
    user && ['SUPER_ADMIN', 'ADMIN'].includes(user.role)

  const canViewReports =
    user && reportRoles.includes(user.role)

  useEffect(() => {
    let active = true

    apiRequest<DashboardData>('/rapports/tableau-de-bord/')
      .then((response) => {
        if (!response) {
          throw new Error('Le serveur a renvoyé une réponse vide.')
        }

        if (active) {
          setData(response)
          setError(null)
        }
      })
      .catch(() => {
        if (active) {
          setError(
            'Les indicateurs ne sont pas disponibles pour le moment.',
          )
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
  }, [])

  const totalCampagnes = data
    ? Object.values(data.campagnes_par_statut).reduce(
        (sum, count) => sum + count,
        0,
      )
    : undefined

  const totalDemandesEnAttente = data
    ? Object.entries(data.demandes_par_statut)
        .filter(([status]) =>
          [
            'SOUMISE',
            'EN_ATTENTE_CONTROLE',
            'EN_ATTENTE_VALIDATION',
          ].includes(status),
        )
        .reduce((sum, [, count]) => sum + count, 0)
    : undefined

  const metrics = [
    {
      icon: 'bi-people',
      label: 'Personnes enregistrées',
      value: data?.total_personnes,
    },
    {
      icon: 'bi-megaphone',
      label: 'Campagnes',
      value: totalCampagnes,
    },
    {
      icon: 'bi-inbox',
      label: 'Recensements',
      value: data?.total_demandes,
    },
    {
      icon: 'bi-hourglass-split',
      label: 'Dossiers en attente',
      value: totalDemandesEnAttente,
    },
  ]

  const workflow = [
    {
      number: '01',
      title: 'Configurer les structures',
      description: 'Définissez les départements, filières et niveaux.',
      to: '/structures',
      icon: 'bi-diagram-3',
      roles: structureViewRoles,
    },
    {
      number: '02',
      title: 'Définir le type de carte',
      description: 'Configurez les champs et les informations à collecter.',
      to: '/types-cartes',
      icon: 'bi-credit-card-2-front',
      roles: administrationRoles,
    },
    {
      number: '03',
      title: 'Ouvrir une campagne',
      description: 'Définissez la période et affectez les agents.',
      to: '/campagnes',
      icon: 'bi-megaphone',
      roles: campaignRoles,
    },
    {
      number: '04',
      title: 'Effectuer le recensement',
      description: 'Enregistrez les personnes et leurs demandes.',
      to: '/recensement',
      icon: 'bi-person-lines-fill',
      roles: campaignRoles,
    },
    {
      number: '05',
      title: 'Vérifier et valider',
      description: 'Contrôlez les informations et traitez les dossiers.',
      to: '/validation',
      icon: 'bi-clipboard-check',
      roles: validationRoles,
    },
    {
      number: '06',
      title: 'Exploiter les données',
      description: 'Consultez les effectifs et les résultats de collecte.',
      to: '/vue-centralisee',
      icon: 'bi-diagram-2',
      roles: campaignRoles,
    },
  ]

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            CARTE-INSTA · COLLECTE ET ORGANISATION
          </div>

          <h1>
            Bonjour{firstName ? ` ${firstName}` : ''}
          </h1>

          <p className="page-subtitle">
            {isAdministrator
              ? 'Préparez vos référentiels, lancez les campagnes et suivez les dossiers jusqu’à leur validation.'
              : 'Retrouvez vos campagnes et suivez les dossiers qui vous sont confiés.'}
          </p>
        </div>

        <Badge
          bg="primary-subtle"
          className="status-badge"
          text="primary"
        >
          {roleLabels[user?.role ?? 'AGENT']}
        </Badge>
      </div>

      {isAdministrator && (
        <Card className="foundation-card border-0">
          <Card.Body>
            <div className="foundation-icon">
              <i
                aria-hidden="true"
                className="bi bi-diagram-3"
              />
            </div>

            <div>
              <h2>
                Commencez par configurer votre établissement
              </h2>

              <p>
                Vérifiez les structures, configurez les types de cartes,
                puis créez une campagne pour ouvrir la collecte.
              </p>

              <div className="dashboard-setup-links">
                <Link to="/structures">
                  1. Structures
                </Link>

                <Link to="/types-cartes">
                  2. Types de cartes
                </Link>

                <Link to="/campagnes">
                  3. Lancer une campagne
                </Link>
              </div>
            </div>
          </Card.Body>
        </Card>
      )}

      {error && (
        <div className="alert alert-warning" role="status">
          {error}
        </div>
      )}

      <div className="section-heading dashboard-section-heading">
        <div>
          <div className="eyebrow">ACTIVITÉ</div>
          <h2>Vue d’ensemble</h2>
        </div>

        {canViewReports && (
          <Link
            className="small fw-semibold text-decoration-none"
            to="/rapports"
          >
            Voir les rapports
            <i
              aria-hidden="true"
              className="bi bi-arrow-right"
            />
          </Link>
        )}
      </div>

      <div className="row g-3 dashboard-metrics">
        {metrics.map((metric) => (
          <div
            className="col-12 col-sm-6 col-xl-3"
            key={metric.label}
          >
            <Card className="dashboard-metric-card h-100">
              <Card.Body>
                <div className="dashboard-metric-icon">
                  <i
                    aria-hidden="true"
                    className={`bi ${metric.icon}`}
                  />
                </div>

                <div className="dashboard-metric-value">
                  {loading
                    ? '—'
                    : metric.value?.toLocaleString('fr-FR') ?? '—'}
                </div>

                <div className="dashboard-metric-label">
                  {metric.label}
                </div>
              </Card.Body>
            </Card>
          </div>
        ))}
      </div>

      <div className="section-heading mt-5">
        <div>
          <div className="eyebrow">
            PARCOURS DE COLLECTE
          </div>

          <h2>Les étapes de votre campagne</h2>
        </div>
      </div>

      <div className="row g-3 dashboard-workflow">
        {workflow
          .filter((step) => user && step.roles.includes(user.role))
          .map((step) => (
            <div
              className="col-12 col-md-6 col-xl-4"
              key={step.number}
            >
              <Card className="dashboard-step-card h-100">
                <Card.Body>
                  <div className="dashboard-step-top">
                    <span>{step.number}</span>

                    <i
                      aria-hidden="true"
                      className={`bi ${step.icon}`}
                    />
                  </div>

                  <h3>{step.title}</h3>

                  <p>{step.description}</p>

                  <Link
                    className="module-card-link"
                    to={step.to}
                  >
                    Ouvrir
                    <i
                      aria-hidden="true"
                      className="bi bi-arrow-right"
                    />
                  </Link>
                </Card.Body>
              </Card>
            </div>
          ))}
      </div>
    </div>
  )
}

// ======================================================
// 6. PAGE 404
// ======================================================

function NotFoundPage() {
  return (
    <div className="page-content">
      <h1>Page introuvable</h1>

      <p className="page-subtitle">
        Cette page n’existe pas ou son module n’est pas encore disponible.
      </p>

      <Link className="btn btn-primary" to="/tableau-de-bord">
        Retour au tableau de bord
      </Link>
    </div>
  )
}

// ======================================================
// 7. PROTECTION DES ROUTES SELON LES RÔLES
// ======================================================

function RequireRole({
  roles,
}: {
  roles: UserRole[]
}) {
  const { user } = useAuth()

  return user && roles.includes(user.role)
    ? <Outlet />
    : <Navigate replace to="/tableau-de-bord" />
}

// ======================================================
// 8. STRUCTURE PRINCIPALE DE L'APPLICATION
// ======================================================

function AppShell() {
  const { user, logout, notice } = useAuth()

  const [navigationOpen, setNavigationOpen] = useState(false)

  if (!user) {
    return null
  }

  const fullName = [
    user.first_name,
    user.last_name,
  ]
    .filter(Boolean)
    .join(' ')

  const displayName = fullName || user.email

  const initials = fullName
    ? fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('')
    : user.email[0]?.toUpperCase()

  return (
    <div className="app-shell">

      {/* BARRE SUPÉRIEURE */}
      <Navbar className="app-topbar">
        <div className="topbar-brand">
          <div
            aria-hidden="true"
            className="brand-mark"
          >
            <i className="bi bi-person-vcard-fill" />
          </div>

          <div>
            <Navbar.Brand
              as={Link}
              className="brand-title"
              to="/tableau-de-bord"
            >
              GESTION DE CARTE INSTA
            </Navbar.Brand>

            <div className="brand-subtitle">
              Gestion des cartes d’identification
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <div className="user-summary">
            <div
              aria-hidden="true"
              className="user-avatar"
            >
              {initials}
            </div>

            <div className="user-details">
              <span className="user-name">
                {displayName}
              </span>

              <span className="user-role">
                {roleLabels[user.role]}
              </span>
            </div>
          </div>

          <Button
            aria-label="Se déconnecter"
            className="logout-button"
            onClick={() => void logout()}
            title="Se déconnecter"
            variant="outline-secondary"
          >
            <i
              aria-hidden="true"
              className="bi bi-box-arrow-right"
            />

            <span>Déconnexion</span>
          </Button>

          <Button
            aria-label="Ouvrir le menu de navigation"
            className="mobile-menu-button"
            onClick={() => setNavigationOpen(true)}
            variant="outline-secondary"
          >
            <i
              aria-hidden="true"
              className="bi bi-list"
            />
          </Button>
        </div>
      </Navbar>

      <div className="workspace">

        {/* MENU LATÉRAL DESKTOP */}
        <aside
          aria-label="Navigation principale"
          className="desktop-sidebar"
        >
          <NavigationContent role={user.role} />

          <div className="sidebar-footer">
            INSTA <span>•</span> Version 1.0
          </div>
        </aside>

        {/* MENU LATÉRAL MOBILE */}
        <Offcanvas
          aria-label="Navigation principale"
          className="mobile-sidebar"
          onHide={() => setNavigationOpen(false)}
          show={navigationOpen}
        >
          <Offcanvas.Header closeButton>
            <Offcanvas.Title>
              Navigation
            </Offcanvas.Title>
          </Offcanvas.Header>

          <Offcanvas.Body className="d-flex flex-column">
            <NavigationContent
              onNavigate={() => setNavigationOpen(false)}
              role={user.role}
            />

            <div className="sidebar-footer mt-auto">
              INSTA <span>•</span> Version 1.0
            </div>
          </Offcanvas.Body>
        </Offcanvas>

        {/* CONTENU PRINCIPAL */}
        <main className="main-content">
          {notice && (
            <div
              className="alert alert-warning m-3 mb-0"
              role="status"
            >
              {notice}
            </div>
          )}

          <Outlet />

          <footer className="app-footer">
            GESTION DE CARTE INSTA
            <span>•</span>
            Établissement INSTA
          </footer>
        </main>
      </div>
    </div>
  )
}

// ======================================================
// 9. ROUTES DE L'APPLICATION
// ======================================================

function App() {
  return (
    <Routes>

      {/* PAGE D'ACCUEIL PUBLIQUE */}
      <Route
        element={<HomePage />}
        path="/"
      />

      {/* FORMULAIRE PUBLIC DE CAMPAGNE */}
      <Route
        element={<PublicCampaignPage />}
        path="/campagne/:jeton"
      />

      {/* CONNEXION */}
      <Route
        element={<LoginPage />}
        path="/login"
      />
      <Route
        element={<LoginPage />}
        path="/connexion"
      />

      {/* ESPACE AUTHENTIFIÉ */}
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>

          {/* TABLEAU DE BORD */}
          <Route
            element={<DashboardPage />}
            path="tableau-de-bord"
          />

          {/* STRUCTURES : CONSULTATION */}
          <Route element={<RequireRole roles={structureViewRoles} />}>
            <Route
              element={<StructuresPage />}
              path="structures"
            />
          </Route>

          {/* TYPES DE CARTES : ADMINISTRATION */}
          <Route element={<RequireRole roles={administrationRoles} />}>
            <Route
              element={<TypesCartesPage />}
              path="types-cartes"
            />
          </Route>

          {/* CAMPAGNES ET RECENSEMENT */}
          <Route element={<RequireRole roles={campaignRoles} />}>
            <Route
              element={<CampagnesPage />}
              path="campagnes"
            />

            <Route
              element={<DemandesPage />}
              path="recensement"
            />

            {/* Ancienne URL conservée pour compatibilité */}
            <Route
              element={<DemandesPage />}
              path="demandes"
            />

            <Route
              element={<VueCentraliseePage />}
              path="vue-centralisee"
            />
          </Route>

          {/* VALIDATION */}
          <Route element={<RequireRole roles={validationRoles} />}>
            <Route
              element={<ValidationPage />}
              path="validation"
            />
          </Route>

          {/* RAPPORTS */}
          <Route element={<RequireRole roles={reportRoles} />}>
            <Route
              element={<PilotagePage initialTab="rapports" />}
              path="rapports"
            />
          </Route>

          {/* EXPORTATIONS */}
          <Route element={<RequireRole roles={exportRoles} />}>
            <Route
              element={<PilotagePage initialTab="donnees" />}
              path="exportations"
            />
          </Route>

          <Route element={<RequireRole roles={productionRoles} />}>
            <Route
              element={<ProductionPage />}
              path="production"
            />
          </Route>

          <Route element={<RequireRole roles={deliveryRoles} />}>
            <Route
              element={<DelivrancePage />}
              path="delivrance"
            />
          </Route>

          {/* ADMINISTRATION */}
          <Route element={<RequireRole roles={administrationRoles} />}>
            <Route
              element={<PilotagePage />}
              path="pilotage"
            />
          </Route>

          {/* PAGE INTROUVABLE */}
          <Route
            element={<NotFoundPage />}
            path="*"
          />

        </Route>
      </Route>
    </Routes>
  )
}

export default App
