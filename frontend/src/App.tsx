import { useState } from 'react'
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
import { LoginPage } from './features/auth/LoginPage'
import { RequireAuth } from './features/auth/RequireAuth'
import { useAuth } from './features/auth/useAuth'
import { roleLabels, type UserRole } from './features/auth/types'
import { PersonnesPage } from './features/referentiels/PersonnesPage'
import { StructuresPage } from './features/referentiels/StructuresPage'
import { TypesCartesPage } from './features/referentiels/TypesCartesPage'
import { CampagnesPage } from './features/cycle/CampagnesPage'
import { DemandesPage } from './features/cycle/DemandesPage'
import { ValidationPage } from './features/validation/ValidationPage'
import { ProductionPage } from './features/production/ProductionPage'
import { DelivrancePage } from './features/production/DelivrancePage'
import { PilotagePage } from './features/pilotage/PilotagePage'
import './App.css'

type NavigationItem = {
  label: string
  icon: string
  active?: boolean
  to?: string
  roles: UserRole[]
}

const allRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'AGENT',
  'CONTROLEUR',
  'RESPONSABLE_VALIDATION',
  'RESPONSABLE_PRODUCTION',
  'AGENT_DELIVRANCE',
]

const administrationRoles: UserRole[] = ['SUPER_ADMIN', 'ADMIN']
const validationRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'CONTROLEUR',
  'RESPONSABLE_VALIDATION',
]
const campaignRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'AGENT',
  'CONTROLEUR',
  'RESPONSABLE_VALIDATION',
]
const productionRoles: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'RESPONSABLE_PRODUCTION',
]
const deliveryRoles: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'AGENT_DELIVRANCE']

const navigationSections: { title: string; items: NavigationItem[] }[] = [
  {
    title: 'GESTION',
    items: [
      {
        label: 'Tableau de bord',
        icon: 'bi-grid-1x2-fill',
        active: true,
        to: '/',
        roles: allRoles,
      },
      { label: 'Personnes', icon: 'bi-people', to: '/personnes', roles: allRoles },
      {
        label: 'Structures',
        icon: 'bi-diagram-3',
        to: '/structures',
        roles: ['SUPER_ADMIN', 'ADMIN', 'AGENT', 'CONTROLEUR'],
      },
      {
        label: 'Types de cartes',
        icon: 'bi-credit-card-2-front',
        to: '/types-cartes',
        roles: administrationRoles,
      },
    ],
  },
  {
    title: 'OPÉRATIONS',
    items: [
      {
        label: 'Campagnes',
        icon: 'bi-megaphone',
        to: '/campagnes',
        roles: campaignRoles,
      },
      {
        label: 'Demandes',
        icon: 'bi-inbox',
        to: '/demandes',
        roles: campaignRoles,
      },
      { label: 'Validation', icon: 'bi-clipboard-check', to: '/validation', roles: validationRoles },
      {
        label: 'Production',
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
        label: 'Rapports et exports',
        icon: 'bi-bar-chart',
        to: '/pilotage',
        roles: ['SUPER_ADMIN', 'ADMIN', 'RESPONSABLE_PRODUCTION'],
      },
      { label: 'Paramètres', icon: 'bi-gear', to: '/pilotage?onglet=administration', roles: administrationRoles },
    ],
  },
]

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
        const visibleItems = section.items.filter((item) => item.roles.includes(role))
        if (visibleItems.length === 0) {
          return null
        }

        return (
          <div className="navigation-section" key={section.title}>
            <div className="navigation-heading">{section.title}</div>
            {visibleItems.map((item) =>
              item.to ? (
                <Nav.Link
                  as={NavLink}
                  className="navigation-link"
                  end={item.active}
                  key={item.label}
                  onClick={onNavigate}
                  to={item.to}
                >
                  <i aria-hidden="true" className={`bi ${item.icon}`} />
                  <span>{item.label}</span>
                </Nav.Link>
              ) : (
                <Nav.Link
                  aria-disabled="true"
                  className="navigation-link navigation-link-disabled"
                  key={item.label}
                  tabIndex={-1}
                >
                  <i aria-hidden="true" className={`bi ${item.icon}`} />
                  <span>{item.label}</span>
                  <Badge bg="light" className="navigation-badge" text="secondary">
                    À venir
                  </Badge>
                </Nav.Link>
              ),
            )}
          </div>
        )
      })}
    </Nav>
  )
}

function DashboardPage() {
  const { user } = useAuth()
  const firstName = user?.first_name.trim()

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ESPACE D’ADMINISTRATION</div>
          <h1>
            Bienvenue{firstName ? `, ${firstName}` : ''} sur APP DE CARTE INSTA
          </h1>
          <p className="page-subtitle">
            Gérez les fiches des personnes, leurs structures et les types de cartes
            depuis un espace unique.
          </p>
        </div>
        <Badge bg="success-subtle" className="status-badge" text="success">
          Socle initialisé
        </Badge>
      </div>

      <Card className="foundation-card border-0">
        <Card.Body>
          <div className="foundation-icon">
            <i aria-hidden="true" className="bi bi-layers" />
          </div>
          <div>
            <h2>Une base prête pour les prochains modules</h2>
            <p>
              Les modules de collecte, de validation, de production et de pilotage
              sont maintenant accessibles selon votre profil.
            </p>
          </div>
        </Card.Body>
      </Card>

      <div className="section-heading">
        <div>
          <div className="eyebrow">FEUILLE DE ROUTE</div>
          <h2>Modules métier</h2>
        </div>
        <span className="text-secondary small">Accès selon votre profil</span>
      </div>

      <div className="row g-3">
        {[
          {
            icon: 'bi-people',
            title: 'Référentiels',
            description: 'Personnes, structures et types de cartes',
            to: '/personnes',
          },
          {
            icon: 'bi-arrow-repeat',
            title: 'Campagnes et demandes',
            description: 'Collecte, synchronisation et suivi des demandes',
            to: '/campagnes',
          },
          {
            icon: 'bi-clipboard-check',
            title: 'Validation',
            description: 'Contrôles, corrections et décisions finales',
            to: '/validation',
          },
          {
            icon: 'bi-printer',
            title: 'Production et délivrance',
            description: 'Attributions, lots, fabrication et remise des cartes',
            to: '/production',
          },
          {
            icon: 'bi-bar-chart',
            title: 'Pilotage',
            description: 'Tableau de bord, rapports et administration',
            to: '/pilotage',
          },
        ].map((module) => (
          <div className="col-12 col-md-6 col-xl-4" key={module.title}>
            <Card className="module-card h-100">
              <Card.Body>
                <div className="module-icon">
                  <i aria-hidden="true" className={`bi ${module.icon}`} />
                </div>
                <div className="d-flex align-items-center justify-content-between gap-2">
                  <h3>{module.title}</h3>
                  {module.to ? (
                    <Badge bg="success-subtle" text="success">
                      Disponible
                    </Badge>
                  ) : (
                    <Badge bg="light" className="navigation-badge" text="secondary">
                      À venir
                    </Badge>
                  )}
                </div>
                <p>{module.description}</p>
                {module.to && (
                  <Link className="module-card-link" to={module.to}>
                    Ouvrir les référentiels
                    <i aria-hidden="true" className="bi bi-arrow-right" />
                  </Link>
                )}
              </Card.Body>
            </Card>
          </div>
        ))}
      </div>
    </div>
  )
}

function NotFoundPage() {
  return (
    <div className="page-content">
      <h1>Page introuvable</h1>
      <p className="page-subtitle">
        Cette page n’existe pas ou son module n’est pas encore disponible.
      </p>
      <Link className="btn btn-primary" to="/">
        Retour au tableau de bord
      </Link>
    </div>
  )
}

function RequireRole({ roles }: { roles: UserRole[] }) {
  const { user } = useAuth()
  return user && roles.includes(user.role)
    ? <Outlet />
    : <Navigate replace to="/" />
}

function AppShell() {
  const { user, logout, notice } = useAuth()
  const [navigationOpen, setNavigationOpen] = useState(false)
  if (!user) {
    return null
  }

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ')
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
      <Navbar className="app-topbar">
        <div className="topbar-brand">
          <div aria-hidden="true" className="brand-mark">
            <i className="bi bi-person-vcard-fill" />
          </div>
          <div>
            <Navbar.Brand as={Link} className="brand-title" to="/">
              APP DE CARTE INSTA
            </Navbar.Brand>
            <div className="brand-subtitle">Gestion des cartes d’identification</div>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="user-summary">
            <div aria-hidden="true" className="user-avatar">
              {initials}
            </div>
            <div className="user-details">
              <span className="user-name">{displayName}</span>
              <span className="user-role">{roleLabels[user.role]}</span>
            </div>
          </div>
          <Button
            aria-label="Se déconnecter"
            className="logout-button"
            onClick={() => void logout()}
            title="Se déconnecter"
            variant="outline-secondary"
          >
            <i aria-hidden="true" className="bi bi-box-arrow-right" />
            <span>Déconnexion</span>
          </Button>
          <Button
            aria-label="Ouvrir le menu de navigation"
            className="mobile-menu-button"
            onClick={() => setNavigationOpen(true)}
            variant="outline-secondary"
          >
            <i aria-hidden="true" className="bi bi-list" />
          </Button>
        </div>
      </Navbar>

      <div className="workspace">
        <aside aria-label="Navigation principale" className="desktop-sidebar">
          <NavigationContent role={user.role} />
          <div className="sidebar-footer">
            INSTA <span>•</span> Version 1.0
          </div>
        </aside>

        <Offcanvas
          aria-label="Navigation principale"
          className="mobile-sidebar"
          onHide={() => setNavigationOpen(false)}
          show={navigationOpen}
        >
          <Offcanvas.Header closeButton>
            <Offcanvas.Title>Navigation</Offcanvas.Title>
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

        <main className="main-content">
          {notice && (
            <div className="alert alert-warning m-3 mb-0" role="status">
              {notice}
            </div>
          )}
          <Outlet />
          <footer className="app-footer">
            APP DE CARTE INSTA <span>•</span> Établissement INSTA
          </footer>
        </main>
      </div>
    </div>
  )
}

function App() {
  return (
    <Routes>
      <Route element={<LoginPage />} path="/connexion" />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route element={<DashboardPage />} index />
          <Route element={<PersonnesPage />} path="personnes" />
          <Route element={<StructuresPage />} path="structures" />
          <Route element={<TypesCartesPage />} path="types-cartes" />
          <Route element={<RequireRole roles={campaignRoles} />}>
            <Route element={<CampagnesPage />} path="campagnes" />
            <Route element={<DemandesPage />} path="demandes" />
          </Route>
          <Route element={<RequireRole roles={validationRoles} />}>
            <Route element={<ValidationPage />} path="validation" />
          </Route>
          <Route element={<RequireRole roles={productionRoles} />}>
            <Route element={<ProductionPage />} path="production" />
          </Route>
          <Route element={<RequireRole roles={deliveryRoles} />}>
            <Route element={<DelivrancePage />} path="delivrance" />
          </Route>
          <Route element={<RequireRole roles={allRoles} />}>
            <Route element={<PilotagePage />} path="pilotage" />
          </Route>
          <Route element={<NotFoundPage />} path="*" />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
