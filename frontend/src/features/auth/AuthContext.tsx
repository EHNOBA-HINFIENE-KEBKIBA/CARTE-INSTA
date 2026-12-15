import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { AuthContext, type AuthStatus } from './auth-context'
import {
  ApiError,
  apiRequest,
  clearAuthTokens,
  getAuthTokens,
  onAuthInvalidated,
  setAuthTokens,
} from '../../shared/api/client'
import type { AuthUser, LoginResponse } from './types'

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 0) {
    return 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.'
  }
  if (error instanceof ApiError && (error.status === 400 || error.status === 401)) {
    return 'Adresse e-mail, mot de passe incorrects ou compte inactif.'
  }
  if (error instanceof ApiError) {
    return `La connexion a échoué (erreur ${error.status}). Réessayez plus tard.`
  }
  return 'Une erreur inattendue empêche la connexion.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>(() =>
    getAuthTokens() ? 'loading' : 'unauthenticated',
  )
  const [notice, setNotice] = useState<string | null>(null)

  const restoreSession = useCallback(async () => {
    try {
      const currentUser = await apiRequest<AuthUser>('/auth/me/')
      if (!currentUser) {
        throw new Error('La réponse du profil utilisateur est vide.')
      }
      setUser(currentUser)
      setStatus('authenticated')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearAuthTokens()
        setUser(null)
        setStatus('unauthenticated')
        return
      }
      setStatus('error')
    }
  }, [])

  const retrySession = useCallback(async () => {
    if (!getAuthTokens()) {
      setUser(null)
      setStatus('unauthenticated')
      return
    }

    setStatus('loading')
    await restoreSession()
  }, [restoreSession])

  const invalidateSession = useCallback(() => {
    setUser(null)
    setStatus('unauthenticated')
  }, [])

  useEffect(() => {
    let active = true
    const unsubscribe = onAuthInvalidated(invalidateSession)
    queueMicrotask(() => {
      if (active && getAuthTokens()) {
        void restoreSession()
      }
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [restoreSession, invalidateSession])

  const login = useCallback(async (email: string, password: string) => {
    setNotice(null)
    try {
      const response = await apiRequest<LoginResponse>('/auth/login/', {
        method: 'POST',
        authenticated: false,
        body: JSON.stringify({ email, password }),
      })
      if (!response?.access || !response.refresh || !response.user) {
        throw new Error('La réponse de connexion est incomplète.')
      }
      setAuthTokens({ access: response.access, refresh: response.refresh })
      setUser(response.user)
      setStatus('authenticated')
    } catch (error) {
      setStatus('unauthenticated')
      throw new Error(getErrorMessage(error), { cause: error })
    }
  }, [])

  const logout = useCallback(async () => {
    const tokens = getAuthTokens()
    setNotice(null)
    try {
      if (tokens) {
        await apiRequest('/auth/logout/', {
          method: 'POST',
          authenticated: false,
          body: JSON.stringify({ refresh: tokens.refresh }),
        })
      }
    } catch {
      setNotice(
        'La session a été fermée sur cet appareil, mais le serveur n’a pas pu révoquer le jeton.',
      )
    } finally {
      clearAuthTokens()
      setUser(null)
      setStatus('unauthenticated')
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      status,
      notice,
      login,
      logout,
      retrySession,
      clearNotice: () => setNotice(null),
    }),
    [user, status, notice, login, logout, retrySession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
