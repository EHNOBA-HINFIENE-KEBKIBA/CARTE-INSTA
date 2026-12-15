import { createContext } from 'react'
import type { AuthUser } from './types'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error'

export type AuthContextValue = {
  user: AuthUser | null
  status: AuthStatus
  notice: string | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  retrySession: () => Promise<void>
  clearNotice: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
