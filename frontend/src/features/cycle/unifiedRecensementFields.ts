import type { CardField, CardFieldType } from '../referentiels/types'

export type PersonFieldKey =
  | 'nom'
  | 'prenoms'
  | 'sexe'
  | 'date_naissance'
  | 'lieu_naissance'
  | 'ville_residence'
  | 'nationalite'
  | 'telephone'
  | 'email'
  | 'matricule'
  | 'photographie'

export type UnifiedRecensementField = {
  key: string
  libelle: string
  type_champ: CardFieldType
  obligatoire: boolean
  options: string[]
  aide: string
  personField?: PersonFieldKey
  cardField?: CardField
  cardFields?: CardField[]
  multipleFiles?: boolean
}

const personFieldDefinitions: Omit<
  UnifiedRecensementField,
  'key' | 'options' | 'aide'
>[] = [
  { libelle: 'Nom', type_champ: 'TEXTE', obligatoire: true, personField: 'nom' },
  { libelle: 'Prénoms', type_champ: 'TEXTE', obligatoire: true, personField: 'prenoms' },
  { libelle: 'Sexe', type_champ: 'CHOIX_UNIQUE', obligatoire: false, personField: 'sexe' },
  { libelle: 'Date de naissance', type_champ: 'DATE', obligatoire: false, personField: 'date_naissance' },
  { libelle: 'Lieu de naissance', type_champ: 'TEXTE', obligatoire: false, personField: 'lieu_naissance' },
  { libelle: 'Ville de résidence', type_champ: 'TEXTE', obligatoire: false, personField: 'ville_residence' },
  { libelle: 'Nationalité', type_champ: 'TEXTE', obligatoire: false, personField: 'nationalite' },
  { libelle: 'Téléphone', type_champ: 'TELEPHONE', obligatoire: false, personField: 'telephone' },
  { libelle: 'E-mail', type_champ: 'EMAIL', obligatoire: false, personField: 'email' },
  { libelle: 'Matricule / identifiant officiel', type_champ: 'MATRICULE', obligatoire: false, personField: 'matricule' },
]

const personFieldOptions: Partial<Record<PersonFieldKey, string[]>> = {
  sexe: ['FEMME', 'HOMME', 'AUTRE'],
}

export const personFieldOptionLabels: Record<string, string> = {
  FEMME: 'Femme',
  HOMME: 'Homme',
  AUTRE: 'Autre',
}

const personFieldLabels: Record<PersonFieldKey, string> = {
  nom: 'Nom',
  prenoms: 'Prénoms',
  sexe: 'Sexe',
  date_naissance: 'Date de naissance',
  lieu_naissance: 'Lieu de naissance',
  ville_residence: 'Ville de résidence',
  nationalite: 'Nationalité',
  telephone: 'Téléphone',
  email: 'E-mail',
  matricule: 'Matricule / identifiant officiel',
  photographie: 'Photographie',
}

function normalizeCode(code: string): string {
  return code.trim().toLocaleLowerCase('fr').replace(/[-\s]+/g, '_')
}

export function personDestinationForCardField(
  field: CardField,
): PersonFieldKey | undefined {
  const code = normalizeCode(field.code)
  if (field.type_champ === 'PHOTO') return 'photographie'
  if (field.type_champ === 'MATRICULE') return 'matricule'

  const codeDestinations: Record<string, PersonFieldKey> = {
    nom: 'nom',
    last_name: 'nom',
    family_name: 'nom',
    prenom: 'prenoms',
    prenoms: 'prenoms',
    first_name: 'prenoms',
    firstname: 'prenoms',
    given_name: 'prenoms',
    sexe: 'sexe',
    gender: 'sexe',
    date_naissance: 'date_naissance',
    birth_date: 'date_naissance',
    lieu_naissance: 'lieu_naissance',
    birth_place: 'lieu_naissance',
    ville_residence: 'ville_residence',
    residence_city: 'ville_residence',
    nationalite: 'nationalite',
    nationality: 'nationalite',
    telephone: 'telephone',
    phone: 'telephone',
    mobile_phone: 'telephone',
    email: 'email',
    email_address: 'email',
    matricule: 'matricule',
    student_id: 'matricule',
    employee_id: 'matricule',
  }
  return codeDestinations[code]
}

export function unifiedKeyForCardField(field: CardField): string {
  const personField = personDestinationForCardField(field)
  return personField ? `person:${personField}` : `card:${field.code}`
}

function cardValueFor(field: CardField, value: string): unknown {
  if (value === '') return ''
  if (['NOMBRE', 'NOMBRE_DECIMAL', 'STRUCTURE'].includes(field.type_champ)) {
    return Number(value)
  }
  if (field.type_champ === 'BOOLEEN') return value === 'true'
  if (field.type_champ === 'CHOIX_MULTIPLE') {
    return value.split(/[|,]/).filter(Boolean)
  }
  return value
}

function personValueFor(field: UnifiedRecensementField, value: string): string {
  if (field.personField !== 'sexe') return value
  const normalized = value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('fr')
  if (['femme', 'feminin', 'female', 'f'].includes(normalized)) return 'FEMME'
  if (['homme', 'masculin', 'male', 'm'].includes(normalized)) return 'HOMME'
  if (['autre', 'other', 'x'].includes(normalized)) return 'AUTRE'
  return value
}

export function createUnifiedRecensementFields(
  cardFields: CardField[],
  options: { photographyRequired?: boolean; documentsRequired?: boolean } = {},
): UnifiedRecensementField[] {
  const fields = new Map<string, UnifiedRecensementField>()

  for (const definition of personFieldDefinitions) {
    const personField = definition.personField!
    const key = `person:${personField}`
    fields.set(key, {
      ...definition,
      key,
      options: personFieldOptions[personField] ?? [],
      aide: '',
    })
  }

  const activeCardFields = cardFields
    .filter((field) => field.actif)
    .sort((left, right) => left.ordre_affichage - right.ordre_affichage)

  fields.set('person:photographie', {
    key: 'person:photographie',
    libelle: personFieldLabels.photographie,
    type_champ: 'PHOTO',
    obligatoire: Boolean(options.photographyRequired),
    options: [],
    aide: '',
    personField: 'photographie',
  })

  const ordinaryCardFields: CardField[] = []
  const photoFields: CardField[] = []
  const documentFields: CardField[] = []

  for (const field of activeCardFields) {
    if (field.type_champ === 'PHOTO') photoFields.push(field)
    else if (field.type_champ === 'FICHIER') documentFields.push(field)
    else ordinaryCardFields.push(field)
  }

  function addCardField(field: CardField) {
    const personField = personDestinationForCardField(field)
    if (personField) {
      const key = `person:${personField}`
      const existing = fields.get(key)
      if (existing) {
        fields.set(key, {
          ...existing,
          libelle: field.libelle,
          type_champ: field.type_champ,
          obligatoire: existing.obligatoire || field.obligatoire,
          options: field.options,
          aide: field.aide,
          cardField: field,
          cardFields: [...(existing.cardFields ?? (existing.cardField ? [existing.cardField] : [])), field],
        })
        return
      }
    }

    fields.set(`card:${field.code}`, {
      key: `card:${field.code}`,
      libelle: field.libelle,
      type_champ: field.type_champ,
      obligatoire: field.obligatoire,
      options: field.options,
      aide: field.aide,
      cardField: field,
      cardFields: [field],
    })
  }

  ordinaryCardFields.forEach(addCardField)
  photoFields.forEach(addCardField)
  documentFields.forEach(addCardField)

  fields.set('documents', {
    key: 'documents',
    libelle: 'Justificatifs',
    type_champ: 'FICHIER',
    obligatoire: Boolean(options.documentsRequired),
    options: [],
    aide: 'PDF, JPEG ou PNG, 10 Mo maximum par fichier.',
    multipleFiles: true,
  })

  const values = [...fields.values()]
  const identityAndContact = values.filter(
    (field) => field.personField && field.personField !== 'photographie',
  )
  const cardSpecific = values.filter(
    (field) =>
      !field.personField &&
      field.key !== 'documents' &&
      field.type_champ !== 'PHOTO' &&
      field.type_champ !== 'FICHIER',
  )
  const photographs = values.filter(
    (field) => field.personField === 'photographie' || field.type_champ === 'PHOTO',
  )
  const files = values.filter(
    (field) =>
      field.key === 'documents' ||
      (field.type_champ === 'FICHIER' && field.key !== 'documents'),
  )

  return [...identityAndContact, ...cardSpecific, ...photographs, ...files]
}

export function initialUnifiedFieldValues(
  fields: UnifiedRecensementField[],
): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => [field.key, field.cardField?.valeur_defaut ?? '']),
  )
}

export function distributeUnifiedValues(
  fields: UnifiedRecensementField[],
  values: Record<string, string>,
): { person: Partial<Record<PersonFieldKey, string>>; specific: Record<string, unknown> } {
  const person: Partial<Record<PersonFieldKey, string>> = {}
  const specific: Record<string, unknown> = {}

  for (const field of fields) {
    const value = values[field.key] ?? ''
    if (field.personField) {
      person[field.personField] = personValueFor(field, value)
    }
    for (const cardField of field.cardFields ?? (field.cardField ? [field.cardField] : [])) {
      specific[cardField.code] = cardValueFor(cardField, value)
    }
  }

  return { person, specific }
}
