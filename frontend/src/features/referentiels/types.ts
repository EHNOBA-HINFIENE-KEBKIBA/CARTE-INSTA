export type PersonStatus =
  | 'ACTIF'
  | 'INACTIF'
  | 'SUSPENDU'
  | 'A_VERIFIER'
  | 'ARCHIVE'

export type PersonIdentifier = {
  id?: number
  type_identifiant:
    | 'MATRICULE_ETUDIANT'
    | 'MATRICULE_PROFESSIONNEL'
    | 'IDENTIFIANT_EXTERNE'
  valeur: string
}

export type Person = {
  id: number
  identifiant_interne: string
  nom: string
  prenoms: string
  sexe: 'HOMME' | 'FEMME' | 'AUTRE' | ''
  date_naissance: string | null
  lieu_naissance: string
  nationalite: string
  telephone: string
  email: string
  photographie: string | null
  statut: PersonStatus
  identifiants: PersonIdentifier[]
  doublons_potentiels: string[]
  cree_le: string
  modifie_le: string
}

export type StructureType =
  | 'ETABLISSEMENT'
  | 'FACULTE'
  | 'DEPARTEMENT'
  | 'FILIERE'
  | 'SERVICE'
  | 'DIRECTION'
  | 'ORGANISATION'
  | 'CLUB'
  | 'ASSOCIATION'
  | 'COMMISSION'

export type Structure = {
  id: number
  nom: string
  code: string
  type_structure: StructureType
  structure_parente: number | null
  active: boolean
  cree_le: string
}

export type Appartenance = {
  id: number
  personne: number
  structure: number
  fonction: string
  date_debut: string
  date_fin: string | null
  active: boolean
  document_justificatif: string
  cree_le: string
}

export type MandateStatus = 'PREVU' | 'ACTIF' | 'TERMINE' | 'INTERROMPU' | 'ANNULE'

export type Mandate = {
  id: number
  personne: number
  organisation: number
  fonction: string
  promotion: string
  date_debut: string
  date_fin_prevue: string | null
  date_fin_effective: string | null
  reference_nomination: string
  document_justificatif: string
  statut: MandateStatus
  cree_le: string
}

export type CardFieldType =
  | 'TEXTE'
  | 'NOMBRE'
  | 'DATE'
  | 'LISTE'
  | 'BOOLEEN'
  | 'STRUCTURE'

export type CardField = {
  id?: number
  libelle: string
  code: string
  type_champ: CardFieldType
  obligatoire: boolean
  valeur_defaut: string
  longueur_maximale: number | null
  ordre_affichage: number
  visible_export: boolean
  options: string[]
  actif: boolean
}

export type CardType = {
  id: number
  nom: string
  code: string
  description: string
  photographie_obligatoire: boolean
  documents_obligatoires: boolean
  duree_validite_jours: number | null
  actif: boolean
  champs: CardField[]
  cree_le: string
  modifie_le: string
}

export const personStatusLabels: Record<PersonStatus, string> = {
  ACTIF: 'Actif',
  INACTIF: 'Inactif',
  SUSPENDU: 'Suspendu',
  A_VERIFIER: 'À vérifier',
  ARCHIVE: 'Archivé',
}

export const structureTypeLabels: Record<StructureType, string> = {
  ETABLISSEMENT: 'Établissement',
  FACULTE: 'Faculté / école',
  DEPARTEMENT: 'Département',
  FILIERE: 'Filière',
  SERVICE: 'Service',
  DIRECTION: 'Direction',
  ORGANISATION: 'Organisation',
  CLUB: 'Club',
  ASSOCIATION: 'Association',
  COMMISSION: 'Commission',
}

export const cardFieldTypeLabels: Record<CardFieldType, string> = {
  TEXTE: 'Texte',
  NOMBRE: 'Nombre',
  DATE: 'Date',
  LISTE: 'Liste de choix',
  BOOLEEN: 'Oui / Non',
  STRUCTURE: 'Référence à une structure',
}
