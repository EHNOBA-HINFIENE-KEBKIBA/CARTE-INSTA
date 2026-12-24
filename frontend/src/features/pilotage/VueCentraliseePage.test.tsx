import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../shared/api/client'
import { fetchAll } from '../cycle/api'
import { VueCentraliseePage } from './VueCentraliseePage'

vi.mock('../../shared/api/client', () => ({ apiRequest: vi.fn() }))
vi.mock('../cycle/api', () => ({
  apiErrorMessage: () => 'Erreur API',
  fetchAll: vi.fn(),
}))

describe('VueCentraliseePage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(fetchAll).mockImplementation(async <T,>() => [] as T[])
    vi.mocked(apiRequest).mockImplementation(async <T,>() => ({
      structures: [
        {
          id: 1,
          nom: 'Région Nord',
          code: 'NORD',
          type_structure: 'REGION',
          structure_parente: null,
          nombre_personnes: 12,
          nombre_recensements: 12,
          nombre_valides: 8,
          nombre_attente: 3,
          nombre_a_corriger: 1,
        },
        {
          id: 2,
          nom: 'Département A',
          code: 'DEP-A',
          type_structure: 'DEPARTEMENT',
          structure_parente: 1,
          nombre_personnes: 5,
          nombre_recensements: 5,
          nombre_valides: 4,
          nombre_attente: 1,
          nombre_a_corriger: 0,
        },
      ],
    } as T))
  })

  it('displays the hierarchy and allows collapsing and expanding a parent', async () => {
    render(<VueCentraliseePage />)

    expect(await screen.findByText('Région Nord')).toBeTruthy()
    expect(screen.getByText('Département A')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Réduire Région Nord' }))
    await waitFor(() => expect(screen.queryByText('Département A')).toBeNull())

    fireEvent.click(screen.getByRole('button', { name: 'Développer Région Nord' }))
    expect(await screen.findByText('Département A')).toBeTruthy()
  })

  it('keeps the parent visible when searching for a nested structure and opens its dossiers', async () => {
    render(<VueCentraliseePage />)

    await screen.findByText('Département A')
    fireEvent.change(screen.getByPlaceholderText('Nom ou code de structure…'), {
      target: { value: 'DEP-A' },
    })
    expect(screen.getByText('Région Nord')).toBeTruthy()
    expect(screen.getByText('Département A')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Afficher les dossiers de Département A' }))
    expect(await screen.findByText('Dossiers · Département A')).toBeTruthy()
    expect(screen.getByText('Aucun dossier pour cette structure et ces filtres.')).toBeTruthy()
  })
})
