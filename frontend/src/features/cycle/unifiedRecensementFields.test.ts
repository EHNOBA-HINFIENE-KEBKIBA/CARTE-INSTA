import { describe, expect, it } from 'vitest'
import type { CardField } from '../referentiels/types'
import {
  createUnifiedRecensementFields,
  distributeUnifiedValues,
  initialUnifiedFieldValues,
} from './unifiedRecensementFields'

function cardField(overrides: Partial<CardField> = {}): CardField {
  return {
    libelle: 'Département',
    code: 'departement',
    type_champ: 'TEXTE',
    obligatoire: false,
    aide: '',
    valeur_defaut: '',
    longueur_minimale: null,
    longueur_maximale: null,
    ordre_affichage: 1,
    visible_export: true,
    afficher_sur_carte: false,
    options: [],
    actif: true,
    ...overrides,
  }
}

describe('createUnifiedRecensementFields', () => {
  it('keeps personal-only and card-only fields in one list', () => {
    const fields = createUnifiedRecensementFields([
      cardField(),
    ])

    expect(fields.map((field) => field.key)).toContain('person:nom')
    expect(fields.map((field) => field.key)).toContain('card:departement')
    expect(fields.filter((field) => field.personField === 'nom')).toHaveLength(1)
  })

  it('merges exact technical matches once and routes the value to both destinations', () => {
    const email = cardField({
      code: 'email',
      libelle: 'Adresse de contact',
      type_champ: 'EMAIL',
      obligatoire: true,
    })
    const fields = createUnifiedRecensementFields([email])
    const merged = fields.find((field) => field.key === 'person:email')
    const values = { ...initialUnifiedFieldValues(fields), 'person:email': 'a@b.cd' }

    expect(fields.filter((field) => field.key === 'person:email')).toHaveLength(1)
    expect(merged?.obligatoire).toBe(true)
    expect(distributeUnifiedValues(fields, values)).toMatchObject({
      person: { email: 'a@b.cd' },
      specific: { email: 'a@b.cd' },
    })
  })

  it('keeps a common field required when either configuration requires it', () => {
    const fields = createUnifiedRecensementFields([
      cardField({ code: 'telephone', obligatoire: true }),
    ])
    const phone = fields.find((field) => field.key === 'person:telephone')

    expect(phone?.obligatoire).toBe(true)
    expect(fields.filter((field) => field.key === 'person:telephone')).toHaveLength(1)
  })

  it('preserves required identity fields when both destinations require them', () => {
    const fields = createUnifiedRecensementFields([
      cardField({ code: 'nom', libelle: 'Nom complet', obligatoire: true }),
    ])
    const name = fields.find((field) => field.key === 'person:nom')

    expect(name?.obligatoire).toBe(true)
    expect(fields.filter((field) => field.personField === 'nom')).toHaveLength(1)
  })

  it('uses explicit code aliases and routes one value to every configured card code', () => {
    const fields = createUnifiedRecensementFields([
      cardField({ code: 'first_name', libelle: 'Prénom', obligatoire: true }),
      cardField({ code: 'prenom', libelle: 'Prénom usuel', ordre_affichage: 2 }),
    ])
    const values = { ...initialUnifiedFieldValues(fields), 'person:prenoms': 'Amina' }

    expect(fields.filter((field) => field.personField === 'prenoms')).toHaveLength(1)
    expect(distributeUnifiedValues(fields, values).specific).toEqual({
      first_name: 'Amina',
      prenom: 'Amina',
    })
  })

  it('does not merge similar labels or composite birth fields without a code mapping', () => {
    const fields = createUnifiedRecensementFields([
      cardField({ code: 'date_et_lieu_naissance', libelle: 'Date et lieu de naissance' }),
      cardField({ code: 'courriel', libelle: 'E-mail' }),
    ])

    expect(fields.some((field) => field.key === 'card:date_et_lieu_naissance')).toBe(true)
    expect(fields.some((field) => field.key === 'card:courriel')).toBe(true)
  })

  it('adds required photography and documents and adapts the list to each card type', () => {
    const studentFields = createUnifiedRecensementFields([
      cardField({ code: 'filiere' }),
    ], { photographyRequired: true, documentsRequired: true })
    const staffFields = createUnifiedRecensementFields([
      cardField({ code: 'service' }),
    ])

    expect(studentFields.map((field) => field.key)).toContain('person:photographie')
    expect(studentFields.find((field) => field.key === 'person:photographie')?.obligatoire).toBe(true)
    expect(studentFields.find((field) => field.key === 'documents')?.multipleFiles).toBe(true)
    expect(studentFields.some((field) => field.key === 'card:filiere')).toBe(true)
    expect(studentFields.some((field) => field.key === 'card:service')).toBe(false)
    expect(staffFields.some((field) => field.key === 'card:service')).toBe(true)
    expect(staffFields.some((field) => field.key === 'card:filiere')).toBe(false)
  })

  it('merges a configured photograph with the personal photograph destination', () => {
    const photoField = cardField({
      code: 'photo',
      libelle: 'Photo de profil',
      type_champ: 'PHOTO',
      obligatoire: true,
    })
    const fields = createUnifiedRecensementFields([photoField])
    const values = { ...initialUnifiedFieldValues(fields), 'person:photographie': 'portrait.png' }

    expect(fields.filter((field) => field.key === 'person:photographie')).toHaveLength(1)
    expect(distributeUnifiedValues(fields, values)).toMatchObject({
      person: { photographie: 'portrait.png' },
      specific: { photo: 'portrait.png' },
    })
  })
})
