import { apiRequest } from '../../shared/api/client'
import { apiErrorMessage } from '../referentiels/api'
import type { PageResult } from './types'

export { apiErrorMessage }

export async function fetchAll<T>(path: string): Promise<T[]> {
  const items: T[] = []
  let page = 1
  let hasNextPage = true

  while (hasNextPage) {
    const separator = path.includes('?') ? '&' : '?'
    const response = await apiRequest<PageResult<T>>(
      `${path}${separator}page=${page}`,
    )
    if (!response) {
      throw new Error('Le serveur a renvoyé une réponse vide.')
    }
    items.push(...response.results)
    hasNextPage = response.next !== null
    page += 1
  }
  return items
}

export function requireData<T>(data: T | null): T {
  if (data === null) {
    throw new Error('Le serveur a renvoyé une réponse vide.')
  }
  return data
}
