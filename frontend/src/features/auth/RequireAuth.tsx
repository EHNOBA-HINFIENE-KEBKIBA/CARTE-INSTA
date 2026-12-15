import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'

export function RequireAuth() {
  const { status, retrySession } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div aria-live="polite" className="auth-loading">
        <div aria-label="Chargement" className="spinner-border text-primary" role="status" />
        <span>Vérification de la session…</span>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="auth-loading">
        <div className="text-center">
          <h1 className="h5">Connexion au serveur impossible</h1>
          <p className="text-secondary">Votre session n’a pas pu être vérifiée.</p>
          <button className="btn btn-primary" onClick={() => void retrySession()} type="button">
            Réessayer
          </button>
        </div>
      </div>
    )
  }

  if (status !== 'authenticated') {
    return <Navigate replace state={{ from: location }} to="/connexion" />
  }

  return <Outlet />
}
