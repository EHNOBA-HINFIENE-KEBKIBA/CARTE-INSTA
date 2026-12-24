import type { CardField, Structure, StructureType } from '../referentiels/types'
import { inferStructureFieldType } from '../referentiels/structureFieldType'

type CampaignStructure = Pick<
  Structure,
  'id' | 'nom' | 'code' | 'type_structure' | 'structure_parente'
> & {
  active?: boolean
  type_carte?: number | null
}

export function structuresDisponiblesPourCampagne(
  structures: CampaignStructure[],
  typeCarteId: number,
  authorizedIds: number[],
): CampaignStructure[] {
  const configured = structures.filter(
    (structure) =>
      structure.active !== false &&
      (structure.type_carte == null || structure.type_carte === typeCarteId),
  )
  if (authorizedIds.length === 0) return configured

  const availableIds = new Set(configured.map((structure) => structure.id))
  const includedIds = new Set(authorizedIds.filter((id) => availableIds.has(id)))
  let changed = true
  while (changed) {
    changed = false
    configured.forEach((structure) => {
      if (
        structure.structure_parente !== null &&
        includedIds.has(structure.structure_parente) &&
        !includedIds.has(structure.id)
      ) {
        includedIds.add(structure.id)
        changed = true
      }
    })
  }

  return configured.filter((structure) => includedIds.has(structure.id))
}

function expectedStructureType(field: CardField): StructureType | undefined {
  if (field.type_structure) return field.type_structure
  return inferStructureFieldType(field.code, field.libelle)
}

export function optionsChampStructure(
  field: CardField,
  fields: CardField[],
  structures: CampaignStructure[],
  values: Record<string, string>,
): CampaignStructure[] {
  const fieldIndex = fields.findIndex((item) => item.code === field.code)
  const parentField = fields
    .slice(0, fieldIndex)
    .reverse()
    .find((item) => item.type_champ === 'STRUCTURE')
  const parentId = parentField ? Number(values[parentField.code]) : null
  const type = expectedStructureType(field)

  if (parentField && !parentId) return []

  let options = structures
  if (parentId) {
    options = options.filter((structure) => structure.structure_parente === parentId)
  } else if (!type) {
    const availableIds = new Set(structures.map((structure) => structure.id))
    options = options.filter(
      (structure) =>
        structure.structure_parente === null ||
        !availableIds.has(structure.structure_parente),
    )
  }

  return type
    ? options.filter((structure) => structure.type_structure === type)
    : options
}
