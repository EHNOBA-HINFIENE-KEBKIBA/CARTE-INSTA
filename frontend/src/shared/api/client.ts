const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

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

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T | null> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')

  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })
  const responseBody = await response.text()

  if (!response.ok) {
    throw new ApiError(response.status, responseBody)
  }

  if (!responseBody) {
    return null
  }

  return JSON.parse(responseBody) as T
}
