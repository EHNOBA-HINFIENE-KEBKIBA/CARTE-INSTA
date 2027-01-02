import { useState, type FormEvent } from 'react'
import { Alert, Button, Form, Spinner } from 'react-bootstrap'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { PasswordInput } from '../../shared/components/PasswordInput'
import { useAuth } from './useAuth'

type LoginLocationState = {
  from?: {
    pathname?: string
  }
}

export function LoginPage() {
  const { login, notice, clearNotice, status } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const from = (location.state as LoginLocationState | null)?.from?.pathname
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const defaultDestination = '/tableau-de-bord'
  const destination =
    from && from !== '/connexion' && from !== '/login' && from !== '/'
      ? from
      : defaultDestination

  if (status === 'authenticated') {
    return <Navigate replace to={destination} />
  }

  if (status === 'loading') {
    return (
      <div aria-live="polite" className="auth-loading">
        <div aria-label="Chargement" className="spinner-border text-primary" role="status" />
        <span>Vérification de la session…</span>
      </div>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    clearNotice()
    try {
      await login(email.trim(), password)
      navigate(destination, { replace: true })
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : 'La connexion a échoué. Vérifiez vos identifiants.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section aria-labelledby="login-title" className="login-card">
        <div className="login-brand">
          <div aria-hidden="true" className="brand-mark">
            <i className="bi bi-person-vcard-fill" />
          </div>
          <div className="eyebrow">INSTITUT NATIONAL SUPÉRIEUR DES SCIENCES ET TECHNIQUE D'ABECHE</div>
          <h1 id="login-title">Connexion</h1>
          <p>Accédez à l’espace de gestion des cartes d’identification.</p>
        </div>

        {notice && (
          <Alert dismissible onClose={clearNotice} variant="warning">
            {notice}
          </Alert>
        )}
        {error && <Alert variant="danger">{error}</Alert>}

        <Form onSubmit={handleSubmit}>
          <Form.Group className="mb-3" controlId="login-email">
            <Form.Label>Adresse e-mail</Form.Label>
            <Form.Control
              autoComplete="username"
              autoFocus
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nom@insta.td"
              required
              type="email"
              value={email}
            />
          </Form.Group>
          <Form.Group className="mb-4" controlId="login-password">
            <Form.Label>Mot de passe</Form.Label>
            <PasswordInput
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              required
              value={password}
            />
          </Form.Group>
          <Button className="w-100 login-submit" disabled={submitting} type="submit">
            {submitting ? (
              <>
                <Spinner animation="border" aria-hidden="true" size="sm" />
                <span className="ms-2">Connexion en cours…</span>
              </>
            ) : (
              'Se connecter'
            )}
          </Button>
        </Form>
        <div className="login-security">
          <i aria-hidden="true" className="bi bi-shield-lock" />
          <span>Accès réservé au personnel autorisé</span>
        </div>
      </section>
      <footer className="login-footer">APP DE CARTE INSTA · Établissement INSTA</footer>
    </main>
  )
}
