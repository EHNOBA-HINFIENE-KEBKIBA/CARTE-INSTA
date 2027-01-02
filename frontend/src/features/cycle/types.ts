import type { CardField, CardType, Structure } from '../referentiels/types'

export type PageResult<T> = {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type CampaignStatus =
  | 'BROUILLON'
  | 'PLANIFIEE'
  | 'ACTIVE'
  | 'SUSPENDUE'
  | 'CLOTUREE'
  | 'ARCHIVE'
  | 'ANNULEE'

export type CampaignAssignment = {
  id: number
  campagne: number
  agent: number
  agent_email?: string
  agent_nom?: string
  cree_le: string
}

export type CampaignFormSnapshot = {
  version: number
  type_carte: Pick<
    CardType,
    | 'id'
    | 'nom'
    | 'code'
    | 'categorie'
    | 'photographie_obligatoire'
    | 'documents_obligatoires'
  >
  champs: CardField[]
  structure: {
    niveaux: {
      code: string
      label: string
      type_structure: string
    }[]
  }
}

export type Campaign = {
  id: number
  reference: string
  nom: string
  description: string
  instructions: string
  type_carte: number
  date_debut: string
  date_fin: string
  annee_academique: string
  statut: CampaignStatus
  collecte_publique_active: boolean
  jeton_public: string
  formulaire_version: number
  formulaire_snapshot?: CampaignFormSnapshot
  affectations: CampaignAssignment[]
  elements_structure_autorises: number[]
  structures_autorisees?: Structure[]
  cree_le: string
  modifie_le: string
}

export type SyncOperation = {
  id: number
  identifiant_operation: string
  campagne: number
  type_operation: 'PERSONNE' | 'DEMANDE'
  donnees: Record<string, unknown>
  statut: 'RECUE' | 'TRAITEE' | 'CONFLIT' | 'ECHEC'
  resultat_serveur: Record<string, unknown>
  erreur: string
  recue_le: string
  traitee_le: string | null
}

export type CardRequestStatus =
  | 'BROUILLON'
  | 'SOUMISE'
  | 'EN_ATTENTE_CONTROLE'
  | 'A_CORRIGER'
  | 'CONTROLEE'
  | 'EN_ATTENTE_VALIDATION'
  | 'VALIDEE'
  | 'REFUSEE'
  | 'ANNULEE'
  | 'CONVERTIE'

export type CardRequest = {
  id: number
  reference: string
  personne: number
  personne_resume?: Pick<
    PersonOption,
    'id' | 'identifiant_interne' | 'nom' | 'prenoms' | 'photographie'
  >
  type_carte: number
  campagne: number | null
  origine: string
  motif: string
  agent_responsable: number | null
  source_collecte: 'AGENT' | 'MOBILE' | 'WEB_PUBLIC' | 'ADMINISTRATION'
  informations_specifiques: Record<string, unknown>
  statut: CardRequestStatus
  motif_refus: string
  date_demande: string
  documents: RequestDocument[]
  cree_le: string
  modifie_le: string
}

export type RequestDocument = {
  id: number
  demande: number
  champ_code: string
  fichier: string
  libelle: string
  ajoute_le: string
}

export type PersonOption = {
  id: number
  identifiant_interne: string
  nom: string
  prenoms: string
  photographie?: string | null
  doublons_potentiels?: string[]
  date_naissance?: string | null
  lieu_naissance?: string
  ville_residence?: string
  nationalite?: string
  sexe?: 'HOMME' | 'FEMME' | 'AUTRE' | ''
  telephone?: string
  email?: string
  identifiants?: { id: number; type_identifiant: string; valeur: string }[]
}

export type CampaignCardType = Pick<
  CardType,
  | 'id'
  | 'nom'
  | 'code'
  | 'categorie'
  | 'champs'
  | 'actif'
  | 'photographie_obligatoire'
  | 'documents_obligatoires'
>

export const campaignStatusLabels: Record<CampaignStatus, string> = {
  BROUILLON: 'Brouillon',
  PLANIFIEE: 'Planifiée',
  ACTIVE: 'Active',
  SUSPENDUE: 'Suspendue',
  CLOTUREE: 'Clôturée',
  ARCHIVE: 'Archivée',
  ANNULEE: 'Annulée',
}

export const requestStatusLabels: Record<CardRequestStatus, string> = {
  BROUILLON: 'Brouillon',
  SOUMISE: 'Soumise',
  EN_ATTENTE_CONTROLE: 'En attente de contrôle',
  A_CORRIGER: 'À corriger',
  CONTROLEE: 'Contrôlée',
  EN_ATTENTE_VALIDATION: 'En attente de validation',
  VALIDEE: 'Validée',
  REFUSEE: 'Refusée',
  ANNULEE: 'Annulée',
  CONVERTIE: 'Convertie',
}
