import { useState } from 'react'
import {
  Badge,
  Button,
  Card,
  Nav,
  Navbar,
  Offcanvas,
} from 'react-bootstrap'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import './App.css'

const navigationSections = [
  {
    title: 'GESTION',
    items: [
      { label: 'Tableau de bord', icon: 'bi-grid-1x2-fill', active: true },
      { label: 'Personnes', icon: 'bi-people' },
      { label: 'Structures', icon: 'bi-diagram-3' },
      { label: 'Types de cartes', icon: 'bi-credit-card-2-front' },
    ],
  },
  {
    title: 'OPÉRATIONS',
    items: [
      { label: 'Campagnes', icon: 'bi-megaphone' },
      { label: 'Demandes', icon: 'bi-inbox' },
      { label: 'Validation', icon: 'bi-clipboard-check' },
      { label: 'Production', icon: 'bi-printer' },
      { label: 'Délivrance', icon: 'bi-box-arrow-up-right' },
    ],
  },
  {
    title: 'ADMINISTRATION',
    items: [
      { label: 'Rapports et exports', icon: 'bi-bar-chart' },
      { label: 'Paramètres', icon: 'bi-gear' },
    ],
  },
]

function NavigationContent({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Nav className="flex-column app-navigation">
      {navigationSections.map((section) => (
        <div className="navigation-section" key={section.title}>
          <div className="navigation-heading">{section.title}</div>
          {section.items.map((item) =>
            item.active ? (
              <Nav.Link
                as={NavLink}
                className="navigation-link"
                end
                key={item.label}
                onClick={onNavigate}
                to="/"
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
      ))}
    </Nav>
  )
}

function DashboardPage() {
  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ESPACE D’ADMINISTRATION</div>
          <h1>Bienvenue sur APP DE CARTE INSTA</h1>
          <p className="page-subtitle">
            Le socle de l’application est prêt. Les modules métier seront
            intégrés progressivement.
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
              L’interface utilise React, TypeScript et Bootstrap. La navigation,
              les composants partagés et le point de connexion à l’API sont en
              place.
            </p>
          </div>
        </Card.Body>
      </Card>

      <div className="section-heading">
        <div>
          <div className="eyebrow">FEUILLE DE ROUTE</div>
          <h2>Modules à intégrer</h2>
        </div>
        <span className="text-secondary small">Disponibles progressivement</span>
      </div>

      <div className="row g-3">
        {[
          {
            icon: 'bi-people',
            title: 'Référentiels',
            description: 'Personnes, structures et types de cartes',
          },
          {
            icon: 'bi-arrow-repeat',
            title: 'Cycle des cartes',
            description: 'Campagnes, demandes et validations',
          },
          {
            icon: 'bi-printer',
            title: 'Production',
            description: 'Lots, suivi de production et délivrance',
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
                  <Badge bg="light" className="navigation-badge" text="secondary">
                    À venir
                  </Badge>
                </div>
                <p>{module.description}</p>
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

function App() {
  const [navigationOpen, setNavigationOpen] = useState(false)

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
          <Badge bg="primary-subtle" className="environment-badge" text="primary">
            Administration
          </Badge>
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
          <NavigationContent />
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
            <NavigationContent onNavigate={() => setNavigationOpen(false)} />
            <div className="sidebar-footer mt-auto">
              INSTA <span>•</span> Version 1.0
            </div>
          </Offcanvas.Body>
        </Offcanvas>

        <main className="main-content">
          <Routes>
            <Route element={<DashboardPage />} path="/" />
            <Route element={<NotFoundPage />} path="*" />
          </Routes>
          <footer className="app-footer">
            APP DE CARTE INSTA <span>•</span> Établissement INSTA
          </footer>
        </main>
      </div>
    </div>
  )
}

export default App
