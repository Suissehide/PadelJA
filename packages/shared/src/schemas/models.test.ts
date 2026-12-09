import { describe, expect, it } from 'vitest'
import { matchScoreSchema, playerSchema } from './models'

describe('schémas partagés', () => {
  it('score : sets avec jeu décisif facultatif', () => {
    expect(
      matchScoreSchema.safeParse([
        { a: 6, b: 4 },
        { a: 7, b: 6, tbA: 7, tbB: 5 },
      ]).success,
    ).toBe(true)
    expect(matchScoreSchema.safeParse([{ a: -1, b: 6 }]).success).toBe(false)
  })

  it('joueur : licence à 7 ou 8 chiffres', () => {
    const base = {
      id: 'p1',
      firstName: 'Léa',
      lastName: 'Martin',
      sex: 'F',
      birthYear: 1994,
      ranking: 1200,
      points: 85,
      source: 'MOJA',
    }
    expect(playerSchema.safeParse({ ...base, licence: '1234567' }).success).toBe(true)
    expect(playerSchema.safeParse({ ...base, licence: '12A4567' }).success).toBe(false)
  })
})
