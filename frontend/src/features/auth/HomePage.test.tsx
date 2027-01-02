import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from './auth-context'
import { HomePage } from './HomePage'
import { LoginPage } from './LoginPage'
import { RequireAuth } from './RequireAuth'

function makeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    status: 'unauthenticated',
    notice: null,
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    retrySession: vi.fn().mockResolvedValue(undefined),
    clearNotice: vi.fn(),
    ...overrides,
  }
}

function renderRoutes(initialEntry: string, auth: AuthContextValue) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route element={<HomePage />} path="/" />
          <Route element={<LoginPage />} path="/login" />
          <Route element={<LoginPage />} path="/connexion" />
          <Route element={<RequireAuth />}>
            <Route element={<div>Tableau de bord privé</div>} path="/tableau-de-bord" />
            <Route element={<div>Structures privées</div>} path="/structures" />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('HomePage and routing', () => {
  afterEach(cleanup)

  it('renders the minimalist public home page on / and navigates to /login', async () => {
    const user = userEvent.setup()
    renderRoutes('/', makeAuth())

    expect(screen.getByText('CARTE-INSTA')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Bienvenue sur CARTE-INSTA' })).toBeTruthy()
    expect(
      screen.getByText(
        "CARTE-INSTA est une plateforme numérique dédiée à la gestion, au recensement et au suivi des demandes de cartes au sein de l'Institut National des Sciences et Techniques d'Abéché.",
      ),
    ).toBeTruthy()
    expect(
      screen.getByAltText("Logo officiel de l'Institut National des Sciences et Techniques d'Abéché"),
    ).toBeTruthy()
    expect(screen.getByText("Institut National des Sciences et Techniques d'Abéché")).toBeTruthy()

    const loginLink = screen.getByRole('link', { name: 'Se connecter' })
    expect(loginLink.getAttribute('href')).toBe('/login')

    await user.click(loginLink)
    expect(screen.getByRole('heading', { name: 'Connexion' })).toBeTruthy()
  })

  it('redirects an already authenticated user from / to /tableau-de-bord', () => {
    renderRoutes(
      '/',
      makeAuth({
        status: 'authenticated',
        user: {
          id: 1,
          email: 'admin@insta.td',
          first_name: 'Admin',
          last_name: 'INSTA',
          telephone: '',
          role: 'ADMIN',
          account_status: 'ACTIVE',
          date_joined: '2026-01-01T00:00:00Z',
        },
      }),
    )

    expect(screen.getByText('Tableau de bord privé')).toBeTruthy()
  })

  it('keeps private routes protected when unauthenticated', () => {
    renderRoutes('/tableau-de-bord', makeAuth())

    expect(screen.getByRole('heading', { name: 'Connexion' })).toBeTruthy()
  })

  it('redirects authenticated users away from /login to /tableau-de-bord', () => {
    renderRoutes(
      '/login',
      makeAuth({
        status: 'authenticated',
        user: {
          id: 2,
          email: 'agent@insta.td',
          first_name: 'Agent',
          last_name: 'INSTA',
          telephone: '',
          role: 'AGENT',
          account_status: 'ACTIVE',
          date_joined: '2026-01-01T00:00:00Z',
        },
      }),
    )

    expect(screen.getByText('Tableau de bord privé')).toBeTruthy()
  })
})
