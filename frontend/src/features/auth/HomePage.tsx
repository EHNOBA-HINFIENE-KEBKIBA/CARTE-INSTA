import { Link, Navigate } from 'react-router-dom'
import instaLogo from '../../assets/insta_logo.png'
import { useAuth } from './useAuth'

export function HomePage() {
  const { status } = useAuth()

  if (status === 'loading') {
    return (
      <div aria-live="polite" className="home-loading">
        <div aria-label="Chargement" className="spinner-border text-light" role="status" />
      </div>
    )
  }

  if (status === 'authenticated') {
    return <Navigate replace to="/tableau-de-bord" />
  }

  return (
    <div className="home-page">
      <main className="home-content">
        <div className="home-logo-frame">
          <img
            alt="Logo officiel de l'Institut National des Sciences et Techniques d'Abéché"
            className="home-logo"
            src={instaLogo}
          />
        </div>

        <p className="home-brand">CARTE-INSTA</p>
        <h1 className="home-title">Bienvenue sur CARTE-INSTA</h1>
        <p className="home-description">
          CARTE-INSTA est une plateforme numérique dédiée à la gestion, au recensement
          et au suivi des demandes de cartes au sein de l&apos;Institut National des
          Sciences et Techniques d&apos;Abéché.
        </p>

        <Link className="btn home-cta" to="/login">
          <i aria-hidden="true" className="bi bi-box-arrow-in-right" />
          <span>Se connecter</span>
        </Link>
      </main>

      <footer className="home-footer">
        Institut National des Sciences et Techniques d&apos;Abéché
      </footer>
    </div>
  )
}
