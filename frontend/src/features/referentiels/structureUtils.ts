export type StructureType =
  | 'ETABLISSEMENT'
  | 'FACULTE'
  | 'DEPARTEMENT'
  | 'FILIERE'
  | 'NIVEAU'
  | 'SERVICE'
  | 'DIRECTION'
  | 'ORGANISATION'
  | 'CLUB'
  | 'ASSOCIATION'
  | 'COMMISSION'

export type StructureLevel = {
  code: string
  label: string
  type_structure: StructureType
}

const defaultChildTypes: Partial<Record<StructureType, StructureType>> = {
  ETABLISSEMENT: 'DEPARTEMENT',
  FACULTE: 'DEPARTEMENT',
  DEPARTEMENT: 'FILIERE',
  FILIERE: 'NIVEAU',
}

const defaultParentTypes: Partial<Record<StructureType, StructureType[]>> = {
  ETABLISSEMENT: [],
  FACULTE: ['ETABLISSEMENT'],
  DEPARTEMENT: ['ETABLISSEMENT', 'FACULTE'],
  FILIERE: ['DEPARTEMENT'],
  NIVEAU: ['FILIERE'],
}

export function getChildStructureType(
  parentType: StructureType,
  levels: readonly StructureLevel[],
): StructureType | undefined {
  const parentLevelIndex = levels.findIndex(
    (level) => level.type_structure === parentType,
  )
  if (parentLevelIndex >= 0) {
    return levels[parentLevelIndex + 1]?.type_structure
  }
  return defaultChildTypes[parentType]
}

export function getAllowedParentStructureTypes(
  childType: StructureType,
  levels: readonly StructureLevel[],
): StructureType[] | undefined {
  const childLevelIndex = levels.findIndex(
    (level) => level.type_structure === childType,
  )
  if (childLevelIndex > 0) {
    return [levels[childLevelIndex - 1].type_structure]
  }
  return defaultParentTypes[childType]
}

export function createStructureCode(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
}
