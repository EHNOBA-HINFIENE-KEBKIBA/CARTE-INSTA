const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'
const TOKEN_STORAGE_KEY = 'insta.auth.tokens'
const AUTH_INVALIDATED_EVENT = 'insta:auth-invalidated'

export function resolveApiMediaUrl(path: string): string {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path)) return path
  const apiBase = new URL(API_BASE_URL, window.location.origin)
  const mediaPath = path.startsWith('/')
    ? path
    : `/media/${path.replace(/^\/+/, '')}`
  return new URL(mediaPath, apiBase.origin).toString()
}

export type AuthTokens = {
  access: string
  refresh: string
}

type ApiRequestOptions = RequestInit & {
  authenticated?: boolean
}

export class ApiError extends Error {
  readonly status: number
  readonly responseBody: string

  constructor(status: number, responseBody: string) {
    super(`La requête API a échoué (${status}).`)
    this.name = 'ApiError'
    this.status = status
    this.responseBody = responseBody
  }
}

export function getAuthTokens(): AuthTokens | null {
  const storedTokens = sessionStorage.getItem(TOKEN_STORAGE_KEY)
  if (!storedTokens) {
    return null
  }

  try {
    const tokens: unknown = JSON.parse(storedTokens)
    if (
      typeof tokens === 'object' &&
      tokens !== null &&
      'access' in tokens &&
      'refresh' in tokens &&
      typeof tokens.access === 'string' &&
      typeof tokens.refresh === 'string'
    ) {
      return { access: tokens.access, refresh: tokens.refresh }
    }
  } catch {
    clearAuthTokens()
    return null
  }

  clearAuthTokens()
  return null
}

export function setAuthTokens(tokens: AuthTokens): void {
  sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens))
}

export function clearAuthTokens(): void {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  window.dispatchEvent(new Event(AUTH_INVALIDATED_EVENT))
}

export function onAuthInvalidated(callback: () => void): () => void {
  window.addEventListener(AUTH_INVALIDATED_EVENT, callback)
  return () => window.removeEventListener(AUTH_INVALIDATED_EVENT, callback)
}

async function fetchApi(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init)
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError(0, '')
    }
    throw error
  }
}

let refreshInFlight: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight
  }

  const tokens = getAuthTokens()
  if (!tokens) {
    return null
  }

  refreshInFlight = (async () => {
    const response = await fetchApi(`${API_BASE_URL}/auth/refresh/`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh: tokens.refresh }),
    })
    const responseBody = await response.text()

    if (!response.ok) {
      if (response.status === 400 || response.status === 401) {
        clearAuthTokens()
        return null
      }
      throw new ApiError(response.status, responseBody)
    }

    const refreshedTokens = JSON.parse(responseBody) as Partial<AuthTokens>
    if (typeof refreshedTokens.access !== 'string') {
      throw new Error('La réponse de renouvellement ne contient pas de jeton access.')
    }

    const nextTokens = {
      access: refreshedTokens.access,
      refresh:
        typeof refreshedTokens.refresh === 'string'
          ? refreshedTokens.refresh
          : tokens.refresh,
    }
    setAuthTokens(nextTokens)
    return nextTokens.access
  })()

  try {
    return await refreshInFlight
  } finally {
    refreshInFlight = null
  }
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T | null> {
  const { authenticated = true, ...requestOptions } = options
  const headers = new Headers(requestOptions.headers)
  headers.set('Accept', 'application/json')

  if (requestOptions.body && !(requestOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  const tokens = authenticated ? getAuthTokens() : null
  if (tokens) {
    headers.set('Authorization', `Bearer ${tokens.access}`)
  }

  const request = () =>
    fetchApi(`${API_BASE_URL}${path}`, {
      ...requestOptions,
      headers,
    })

  let response = await request()
  if (response.status === 401 && authenticated && tokens) {
    const accessToken = await refreshAccessToken()
    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`)
      response = await request()
    }
  }

  const responseBody = await response.text()
  if (!response.ok) {
    throw new ApiError(response.status, responseBody)
  }

  if (!responseBody) {
    return null
  }

  return JSON.parse(responseBody) as T
}

export async function downloadApiFile(path: string): Promise<void> {
  const headers = new Headers({ Accept: '*/*' })
  const tokens = getAuthTokens()
  if (tokens) {
    headers.set('Authorization', `Bearer ${tokens.access}`)
  }

  const request = () => fetchApi(`${API_BASE_URL}${path}`, { headers })
  let response = await request()
  if (response.status === 401 && tokens) {
    const accessToken = await refreshAccessToken()
    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`)
      response = await request()
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, await response.text())
  }

  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? 'telechargement'
  const objectUrl = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
}
