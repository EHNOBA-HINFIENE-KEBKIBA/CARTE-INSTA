import type { Campaign } from '../cycle/types'

export type AttributionStatus =
  | 'EN_PREPARATION'
  | 'EN_ATTENTE_VALIDATION'
  | 'VALIDEE'
  | 'PRETE_PRODUCTION'
  | 'EN_PRODUCTION'
  | 'PRODUITE'
  | 'PRETE_DELIVRANCE'
  | 'DELIVREE'
  | 'ACTIVE'
  | 'EXPIREE'
  | 'SUSPENDUE'
  | 'REMPLACEE'
  | 'ANNULEE'

export type AttributionHistory = {
  id: number
  ancien_statut: string
  nouveau_statut: string
  motif: string
  utilisateur: number
  cree_le: string
}

export type Attribution = {
  id: number
  reference: string
  personne: number
  type_carte: number
  demande_origine: number
  campagne: number | null
  date_attribution: string
  date_debut_validite: string
  date_fin_validite: string
  statut: AttributionStatus
  numero_carte: string
  attribution_remplacee: number | null
  motif_remplacement: string
  motif_historique?: string
  historique: AttributionHistory[]
  cree_le: string
  modifie_le: string
}

export type ProductionStatus =
  | 'A_PRODUIRE'
  | 'EN_PRODUCTION'
  | 'PRODUIT'
  | 'DEFECTUEUX'
  | 'A_REIMPRIMER'
  | 'ANNULE'

export type ProductionElement = {
  id: number
  lot: number
  attribution: number
  numero_carte: string
  statut: ProductionStatus
  motif_defectuosite: string
  modifie_le: string
}

export type ProductionLotStatus =
  | 'PREPARE'
  | 'EXPORTE'
  | 'EN_COURS'
  | 'PARTIELLEMENT_PRODUIT'
  | 'PRODUIT'
  | 'SUSPENDU'
  | 'ANNULE'

export type ProductionLot = {
  id: number
  reference: string
  type_carte: number
  campagne: number | null
  responsable: number
  nombre_cartes: number
  statut: ProductionLotStatus
  observations: string
  elements: ProductionElement[]
  cree_le: string
}

export type Reprint = {
  id: number
  attribution: number
  element_production: number
  motif: string
  utilisateur: number
  cree_le: string
}

export type DeliveryStatus = 'DELIVREE' | 'REFUSEE' | 'INDISPONIBLE'

export type Delivery = {
  id: number
  attribution: number
  beneficiaire_identifie: boolean
  date_remise: string
  agent: number
  statut: DeliveryStatus
  observation: string
  cree_le: string
}

export type ProductionCampaign = Pick<Campaign, 'id' | 'reference' | 'nom'>
export type PersonName = { id: number; nom: string; prenoms: string; identifiant_interne: string }

export const attributionStatusLabels: Record<AttributionStatus, string> = {
  EN_PREPARATION: 'En préparation',
  EN_ATTENTE_VALIDATION: 'En attente de validation',
  VALIDEE: 'Validée',
  PRETE_PRODUCTION: 'Prête pour production',
  EN_PRODUCTION: 'En production',
  PRODUITE: 'Produite',
  PRETE_DELIVRANCE: 'Prête à délivrer',
  DELIVREE: 'Délivrée',
  ACTIVE: 'Active',
  EXPIREE: 'Expirée',
  SUSPENDUE: 'Suspendue',
  REMPLACEE: 'Remplacée',
  ANNULEE: 'Annulée',
}
