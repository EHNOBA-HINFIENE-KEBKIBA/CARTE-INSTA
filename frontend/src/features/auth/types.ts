export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'AGENT'
  | 'CONTROLEUR'
  | 'RESPONSABLE_VALIDATION'
  | 'RESPONSABLE_PRODUCTION'
  | 'AGENT_DELIVRANCE'

export type AuthUser = {
  id: number
  email: string
  first_name: string
  last_name: string
  telephone: string
  role: UserRole
  account_status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'DISABLED'
  date_joined: string
}

export type LoginResponse = {
  access: string
  refresh: string
  user: AuthUser
}

export const roleLabels: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super administrateur',
  ADMIN: 'Administrateur',
  AGENT: 'Agent de collecte',
  CONTROLEUR: 'Contrôleur',
  RESPONSABLE_VALIDATION: 'Responsable de validation',
  RESPONSABLE_PRODUCTION: 'Responsable de production',
  AGENT_DELIVRANCE: 'Agent de délivrance',
}
