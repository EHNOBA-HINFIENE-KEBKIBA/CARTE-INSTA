import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAll } from './api'
import { StructuresPage } from './StructuresPage'
import {
  createStructureCode,
  getAllowedParentStructureTypes,
  getChildStructureType,
} from './structureUtils'

vi.mock('../../shared/api/client', () => ({ apiRequest: vi.fn() }))
vi.mock('./api', () => ({
  apiErrorMessage: () => 'Erreur API',
  fetchAll: vi.fn(),
}))

const studentLevels = [
  { code: 'departement', label: 'Département', type_structure: 'DEPARTEMENT' as const },
  { code: 'filiere', label: 'Filière', type_structure: 'FILIERE' as const },
  { code: 'niveau', label: 'Niveau', type_structure: 'NIVEAU' as const },
]

describe('structure hierarchy helpers', () => {
  afterEach(cleanup)

  it('selects the next configured level for a child structure', () => {
    expect(getChildStructureType('DEPARTEMENT', studentLevels)).toBe('FILIERE')
    expect(getChildStructureType('FILIERE', studentLevels)).toBe('NIVEAU')
    expect(getAllowedParentStructureTypes('NIVEAU', studentLevels)).toEqual([
      'FILIERE',
    ])
  })

  it('generates codes from the structure name without parent prefixes or suffixes', () => {
    expect(createStructureCode('Licence 1')).toBe('LICENCE_1')
    expect(createStructureCode('Licence 1')).toBe('LICENCE_1')
  })
})

describe('StructuresPage', () => {
  beforeEach(() => {
    vi.mocked(fetchAll).mockImplementation(async <T,>(path: string) => {
      const data: Record<string, unknown[]> = {
        '/structures/': [
          {
            id: 1,
            nom: 'Département informatique',
            code: 'DEP_INFO',
            type_structure: 'DEPARTEMENT',
            structure_parente: null,
            type_carte: 1,
            modele_origine: 1,
            active: true,
          },
          {
            id: 2,
            nom: 'Génie logiciel',
            code: 'GENIE_LOG',
            type_structure: 'FILIERE',
            structure_parente: 1,
            type_carte: 1,
            modele_origine: 1,
            active: true,
          },
          {
            id: 3,
            nom: 'Génie biologique',
            code: 'GENIE_BIO',
            type_structure: 'FILIERE',
            structure_parente: 1,
            type_carte: 1,
            modele_origine: 1,
            active: true,
          },
          {
            id: 4,
            nom: 'Licence 1',
            code: 'GENIE_LOGICIEL_LICENCE_1',
            type_structure: 'NIVEAU',
            structure_parente: 2,
            type_carte: 1,
            modele_origine: 1,
            active: true,
          },
        ],
        '/types-cartes/': [{ id: 1, nom: 'Carte étudiante' }],
        '/modeles-structures/': [{
          id: 1,
          nom: 'Modèle étudiant',
          code: 'ETUDIANT',
          categorie: 'ETUDIANTE',
          description: '',
          niveaux: studentLevels,
          actif: true,
          cree_le: '',
        }],
      }
      return (data[path] ?? []) as T[]
    })
  })

  afterEach(cleanup)

  it('opens a second filiere with the next level selected and a reusable level code', async () => {
    render(<StructuresPage />)

    await screen.findByText('Sélectionnez un type de carte')
    const selectors = screen.getAllByRole('combobox')
    fireEvent.change(selectors[0], { target: { value: '1' } })
    fireEvent.change(selectors[1], { target: { value: '1' } })

    expect(await screen.findByText('Niveau · LICENCE_1')).toBeTruthy()
    const collapseButton = await screen.findByRole('button', {
      name: 'Réduire Département informatique',
    })
    fireEvent.click(collapseButton)
    expect(screen.queryByText('Génie biologique')).toBeNull()
    fireEvent.click(screen.getByRole('button', {
      name: 'Développer Département informatique',
    }))

    const secondFiliere = await screen.findByText('Génie biologique')
    const row = secondFiliere.closest('.d-flex.align-items-center.justify-content-between')
    if (!(row instanceof HTMLElement)) throw new Error('Filière row not found')
    fireEvent.click(within(row).getByRole('button', { name: /Ajouter/ }))

    const modalSelectors = screen.getAllByRole('combobox')
    expect((modalSelectors[2] as HTMLSelectElement).value).toBe('NIVEAU')
    expect((modalSelectors[3] as HTMLSelectElement).value).toBe('3')

    fireEvent.change(screen.getByPlaceholderText('Ex. Département Informatique'), {
      target: { value: 'Licence 1' },
    })
    expect((screen.getByPlaceholderText('Ex. DEPT_INFO') as HTMLInputElement).value).toBe(
      'LICENCE_1',
    )
  })
})
