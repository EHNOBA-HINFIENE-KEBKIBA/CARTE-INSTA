import type { StructureType } from './types'

export function inferStructureFieldType(
  code: string,
  label: string,
): StructureType | undefined {
  const normalized = `${code} ${label}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')

  if (normalized.includes('departement') || normalized.includes('department')) {
    return 'DEPARTEMENT'
  }
  if (normalized.includes('filiere') || normalized.includes('program')) {
    return 'FILIERE'
  }
  if (
    normalized.includes('niveau') ||
    normalized.includes('level') ||
    normalized.includes('licence')
  ) {
    return 'NIVEAU'
  }
  return undefined
}
