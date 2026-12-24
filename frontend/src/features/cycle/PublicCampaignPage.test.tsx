import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../shared/api/client'
import { PublicCampaignPage } from './PublicCampaignPage'

vi.mock('react-router-dom', () => ({
  useParams: () => ({ jeton: 'test-token' }),
}))
vi.mock('../../shared/api/client', () => ({ apiRequest: vi.fn() }))
vi.mock('./api', () => ({
  apiErrorMessage: () => 'Erreur API',
}))

const field = {
  libelle: 'Adresse électronique',
  code: 'email',
  type_champ: 'EMAIL' as const,
  obligatoire: true,
  aide: '',
  valeur_defaut: '',
  longueur_minimale: null,
  longueur_maximale: null,
  ordre_affichage: 1,
  visible_export: true,
  afficher_sur_carte: false,
  options: [],
  actif: true,
}

describe('PublicCampaignPage', () => {
  beforeEach(() => {
    vi.stubGlobal('crypto', { randomUUID: () => 'idempotency-key' })
    vi.mocked(apiRequest).mockResolvedValue({
      reference: 'CAMP-TEST',
      nom: 'Campagne de recensement',
      description: '',
      instructions: '',
      date_fin: '2027-01-31',
      annee_academique: '',
      formulaire_version: 1,
      type_carte: {
        id: 1,
        nom: 'Carte membre',
        photographie_obligatoire: false,
        documents_obligatoires: false,
        champs: [field],
      },
      structures: [],
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('renders shared identity and card fields once in one unsectioned form', async () => {
    render(<PublicCampaignPage />)

    await waitFor(() => expect(screen.getByRole('heading', {
      name: 'Formulaire de recensement',
    })).toBeTruthy())

    expect(screen.getAllByLabelText(/adresse électronique/i)).toHaveLength(1)
    expect(screen.queryByLabelText(/^e-mail$/i)).toBeNull()
    expect(screen.getByLabelText('Nom *')).toBeTruthy()
    expect(screen.getByLabelText('Prénoms *')).toBeTruthy()
    expect(screen.queryByText('Informations personnelles')).toBeNull()
    expect(screen.queryByText('Informations demandées')).toBeNull()
    expect(screen.queryByText('Champs communs')).toBeNull()
    expect(screen.getByRole('button', { name: /envoyer ma demande/i })).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Nom *'), { target: { value: 'Diallo' } })
    fireEvent.change(screen.getByLabelText('Prénoms *'), { target: { value: 'Amina' } })
    fireEvent.change(screen.getByLabelText(/adresse électronique/i), {
      target: { value: 'amina@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Date de naissance'), {
      target: { value: '2005-04-03' },
    })
    fireEvent.submit(document.querySelector('form')!)

    await waitFor(() => {
      expect(vi.mocked(apiRequest).mock.calls.some(([, options]) =>
        options?.method === 'POST',
      )).toBe(true)
    })
    const postCall = vi.mocked(apiRequest).mock.calls.find(([, options]) =>
      options?.method === 'POST',
    )
    const payload = postCall?.[1]?.body as FormData
    expect(payload.get('email')).toBe('amina@example.com')
    expect(JSON.parse(String(payload.get('informations_specifiques')))).toEqual({
      email: 'amina@example.com',
    })
  })
})
