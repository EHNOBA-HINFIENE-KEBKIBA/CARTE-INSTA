import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Structure } from '../referentiels/types'
import { RequestDetailsModal } from './DemandesPage'
import type { Campaign, CampaignCardType, CardRequest, PersonOption } from './types'

vi.mock('../../shared/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../shared/api/client')>()
  return { ...original, apiRequest: vi.fn().mockResolvedValue([]) }
})

const cardType: CampaignCardType = {
  id: 3,
  nom: 'Carte membre',
  code: 'CARTE_MEMBRE',
  categorie: 'CLUB',
  actif: true,
  photographie_obligatoire: false,
  documents_obligatoires: false,
  champs: [
    {
      id: 1,
      libelle: 'Nom complet',
      code: 'nom',
      type_champ: 'TEXTE',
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
    },
    {
      id: 2,
      libelle: 'Téléphone de contact',
      code: 'telephone',
      type_champ: 'TELEPHONE',
      obligatoire: false,
      aide: '',
      valeur_defaut: '',
      longueur_minimale: null,
      longueur_maximale: null,
      ordre_affichage: 2,
      visible_export: true,
      afficher_sur_carte: false,
      options: [],
      actif: true,
    },
    {
      id: 3,
      libelle: 'Département',
      code: 'departement',
      type_champ: 'STRUCTURE',
      type_structure: 'DEPARTEMENT',
      obligatoire: false,
      aide: '',
      valeur_defaut: '',
      longueur_minimale: null,
      longueur_maximale: null,
      ordre_affichage: 3,
      visible_export: true,
      afficher_sur_carte: false,
      options: [],
      actif: true,
    },
    {
      id: 4,
      libelle: 'Fonction associative',
      code: 'fonction',
      type_champ: 'TEXTE',
      obligatoire: false,
      aide: '',
      valeur_defaut: '',
      longueur_minimale: null,
      longueur_maximale: null,
      ordre_affichage: 4,
      visible_export: true,
      afficher_sur_carte: false,
      options: [],
      actif: true,
    },
  ],
}

const person: PersonOption = {
  id: 8,
  identifiant_interne: 'PER-2026-00008',
  nom: 'Diallo',
  prenoms: 'Amina',
  photographie: '/media/photos/personnes/amina.jpg',
  sexe: 'FEMME',
  date_naissance: '2005-04-03',
  lieu_naissance: 'N’Djamena',
  ville_residence: 'N’Djamena',
  nationalite: 'Tchadienne',
  telephone: '+23566123456',
  email: 'amina@example.com',
  identifiants: [],
}

const request: CardRequest = {
  id: 15,
  reference: 'DEM-2026-AB12345678',
  personne: person.id,
  personne_resume: {
    id: person.id,
    identifiant_interne: person.identifiant_interne,
    nom: person.nom,
    prenoms: person.prenoms,
    photographie: person.photographie,
  },
  type_carte: cardType.id,
  campagne: 5,
  origine: 'CAMPAGNE',
  motif: 'PREMIERE_DELIVRANCE',
  agent_responsable: null,
  source_collecte: 'WEB_PUBLIC',
  informations_specifiques: {
    nom: 'Diallo',
    telephone: '+23566123456',
    departement: 4,
    fonction: 'Trésorière',
  },
  statut: 'SOUMISE',
  motif_refus: '',
  date_demande: '2026-12-23',
  documents: [
    {
      id: 1,
      demande: 15,
      champ_code: '',
      fichier: '/media/documents/demandes/attestation.png',
      libelle: 'Attestation.png',
      ajoute_le: '2026-12-23T10:00:00Z',
    },
    {
      id: 2,
      demande: 15,
      champ_code: '',
      fichier: '/media/documents/demandes/justificatif.pdf',
      libelle: 'Justificatif.pdf',
      ajoute_le: '2026-12-23T10:01:00Z',
    },
  ],
  cree_le: '2026-12-23T10:00:00Z',
  modifie_le: '2026-12-23T10:00:00Z',
}

const campaign: Campaign = {
  id: 5,
  reference: 'CAMP-2026',
  nom: 'Collecte 2026',
  description: '',
  instructions: '',
  type_carte: cardType.id,
  date_debut: '2026-01-01',
  date_fin: '2026-12-31',
  annee_academique: '2026-2027',
  statut: 'ACTIVE',
  collecte_publique_active: true,
  jeton_public: '',
  formulaire_version: 1,
  affectations: [],
  elements_structure_autorises: [],
  cree_le: '',
  modifie_le: '',
}

const structures: Structure[] = [{
  id: 4,
  nom: 'Informatique',
  code: 'INFO',
  type_structure: 'DEPARTEMENT',
  structure_parente: null,
  type_carte: cardType.id,
  modele_origine: null,
  active: true,
  cree_le: '',
}]

function renderDetails(currentRequest = request, currentPerson?: PersonOption) {
  return render(
    <RequestDetailsModal
      campaign={campaign}
      cardType={cardType}
      onHide={vi.fn()}
      person={currentPerson}
      request={currentRequest}
      structures={structures}
    />,
  )
}

describe('RequestDetailsModal', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('shows one consolidated identity, resolves structure names, and previews attached files', async () => {
    renderDetails(request, person)

    expect(screen.getByRole('heading', { name: 'Amina Diallo' })).toBeTruthy()
    expect(screen.getByAltText('Photographie de Amina Diallo').getAttribute('src')).toBe(
      new URL(person.photographie!, window.location.origin).toString(),
    )
    expect(screen.getByText('PER-2026-00008')).toBeTruthy()
    expect(screen.getByText('DEM-2026-AB12345678')).toBeTruthy()
    expect(screen.getAllByText('Téléphone')).toHaveLength(1)
    expect(screen.queryByText('Nom complet')).toBeNull()
    expect(screen.getByText('Informatique')).toBeTruthy()
    expect(screen.getByText('Trésorière')).toBeTruthy()
    expect(screen.queryByText('Aucun document joint.')).toBeNull()
    expect(screen.getByRole('link', { name: 'Justificatif.pdf' }).getAttribute('href')).toBe(
      new URL('/media/documents/demandes/justificatif.pdf', window.location.origin).toString(),
    )

    await waitFor(() => {
      expect(screen.getByAltText('Aperçu de Attestation.png')).toBeTruthy()
    })
  })

  it('shows a neutral photo fallback and the empty-document message when data is missing', () => {
    renderDetails(
      { ...request, documents: [], personne_resume: undefined },
      { ...person, photographie: null },
    )

    expect(screen.getByRole('img', { name: 'Photographie indisponible' })).toBeTruthy()
    expect(screen.getByText('Aucun document joint.')).toBeTruthy()
  })

  it('allows opening the person photo at a larger size', async () => {
    renderDetails(request, person)
    fireEvent.click(screen.getByRole('button', {
      name: /agrandir la photo de photographie de amina diallo/i,
    }))

    await waitFor(() => {
      expect(screen.getAllByAltText('Photographie de Amina Diallo').length).toBeGreaterThan(1)
    })
  })

  it('falls back when the photo URL cannot be loaded', () => {
    renderDetails(request, person)
    fireEvent.error(screen.getByAltText('Photographie de Amina Diallo'))

    expect(screen.getByRole('img', { name: 'Photographie indisponible' })).toBeTruthy()
  })

  it('never presents an unresolved structure id as its name', () => {
    render(
      <RequestDetailsModal
        campaign={campaign}
        cardType={cardType}
        onHide={vi.fn()}
        person={person}
        request={request}
        structures={[]}
      />,
    )

    expect(screen.getByText('Structure indisponible')).toBeTruthy()
    expect(screen.queryByText('4', { selector: 'dd' })).toBeNull()
  })

  it('keeps unknown saved fields visible rather than dropping their values', () => {
    renderDetails({
      ...request,
      informations_specifiques: { champ_archive: 'Valeur conservée' },
    }, person)

    expect(screen.getByText('Valeur conservée')).toBeTruthy()
  })
})
