import { apiRequest } from '../../shared/api/client'

export type PageResult<T> = {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export async function requireApiData<T>(
  path: string,
  options?: RequestInit & { authenticated?: boolean },
): Promise<T> {
  const response = await apiRequest<T>(path, options)
  if (response === null) {
    throw new Error('Le serveur a renvoyé une réponse vide.')
  }
  return response
}

export async function fetchAll<T>(path: string): Promise<T[]> {
  const results: T[] = []
  let page = 1
  let hasNextPage = true

  while (hasNextPage) {
    const separator = path.includes('?') ? '&' : '?'
    const response = await requireApiData<PageResult<T>>(
      `${path}${separator}page=${page}`,
    )
    results.push(...response.results)
    hasNextPage = response.next !== null
    page += 1
  }

  return results
}

function flattenError(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value]
  }
  if (Array.isArray(value)) {
    return value.flatMap(flattenError)
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, details]) =>
      flattenError(details).map((detail) => `${key}: ${detail}`),
    )
  }
  return []
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof Error && 'responseBody' in error) {
    try {
      const body: unknown = JSON.parse(String(error.responseBody))
      const messages = flattenError(body)
      if (messages.length > 0) {
        return messages.join(' ')
      }
    } catch {
      return error.message
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

export function mediaUrl(path: string | null): string | null {
  if (!path) {
    return null
  }
  if (/^https?:\/\//i.test(path)) {
    return path
  }
  return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
}

export function toIsoDate(value: string): string {
  return value ? value : ''
}
