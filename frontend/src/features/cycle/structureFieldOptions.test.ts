import { describe, expect, it } from 'vitest'
import type { CardField, Structure } from '../referentiels/types'
import { inferStructureFieldType } from '../referentiels/structureFieldType'
import {
  optionsChampStructure,
  structuresDisponiblesPourCampagne,
} from './structureFieldOptions'

const departmentsAndTracks: Structure[] = [
  {
    id: 1,
    nom: 'Génie mécanique',
    code: 'GENIE_MECANIQUE',
    type_structure: 'DEPARTEMENT',
    structure_parente: null,
    type_carte: 7,
    modele_origine: null,
    active: true,
    cree_le: '',
  },
  {
    id: 2,
    nom: 'Génie logiciel',
    code: 'GENIE_LOGICIEL',
    type_structure: 'FILIERE',
    structure_parente: 1,
    type_carte: 7,
    modele_origine: null,
    active: true,
    cree_le: '',
  },
  {
    id: 3,
    nom: 'Génie biologique',
    code: 'GENIE_BIOLOGIQUE',
    type_structure: 'FILIERE',
    structure_parente: 1,
    type_carte: 7,
    modele_origine: null,
    active: true,
    cree_le: '',
  },
  {
    id: 4,
    nom: 'Génie informatique',
    code: 'GENIE_INFORMATIQUE',
    type_structure: 'DEPARTEMENT',
    structure_parente: null,
    type_carte: 7,
    modele_origine: null,
    active: true,
    cree_le: '',
  },
  {
    id: 5,
    nom: 'Licence 1',
    code: 'LICENCE_1',
    type_structure: 'NIVEAU',
    structure_parente: 2,
    type_carte: 7,
    modele_origine: null,
    active: true,
    cree_le: '',
  },
]

function structureField(code: string, libelle: string, ordre_affichage: number): CardField {
  return {
    code,
    libelle,
    type_champ: 'STRUCTURE',
    obligatoire: true,
    aide: '',
    valeur_defaut: '',
    longueur_minimale: null,
    longueur_maximale: null,
    ordre_affichage,
    visible_export: true,
    afficher_sur_carte: false,
    options: [],
    actif: true,
  }
}

describe('structure options for campaign fields', () => {
  const departement = structureField('departement', 'Département', 1)
  const filiere = structureField('filiere', 'Filière', 2)
  const niveau = structureField('niveau', 'Niveau', 3)
  const fields = [departement, filiere, niveau]

  it('uses configured campaign departments and includes their configured descendants', () => {
    const available = structuresDisponiblesPourCampagne(
      departmentsAndTracks,
      7,
      [1],
    )

    expect(available.map((item) => item.id)).toEqual([1, 2, 3, 5])
    expect(
      optionsChampStructure(departement, fields, available, {}).map((item) => item.id),
    ).toEqual([1])
  })

  it('shows only the configured child filieres and levels of the selected parent', () => {
    const available = structuresDisponiblesPourCampagne(
      departmentsAndTracks,
      7,
      [1],
    )

    expect(
      optionsChampStructure(filiere, fields, available, { departement: '1' }).map(
        (item) => item.id,
      ),
    ).toEqual([2, 3])
    expect(
      optionsChampStructure(niveau, fields, available, {
        departement: '1',
        filiere: '2',
      }).map((item) => item.id),
    ).toEqual([5])
    expect(optionsChampStructure(filiere, fields, available, {})).toEqual([])
  })

  it('infers the field structure subtype from French labels and technical codes', () => {
    expect(inferStructureFieldType('departement', 'Département')).toBe(
      'DEPARTEMENT',
    )
    expect(inferStructureFieldType('filiere', 'Filière')).toBe('FILIERE')
    expect(inferStructureFieldType('niveau', 'Niveau')).toBe('NIVEAU')
  })
})
