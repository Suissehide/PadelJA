import { describe, expect, it } from 'vitest'
import { getRules, pointsFor, pointsTable, sharedRankPoints } from './index'

const { points, categories } = getRules('2026-2027')

describe('barème 2026-2027 : structure', () => {
  it('chaque catégorie a son barème', () => {
    for (const c of categories) expect(points.byPairs[c] ?? points.fixed[c]).toBeDefined()
  })

  it('P25 à P250 : une colonne par tranche, autant de rangs que la tranche, le vainqueur prend la catégorie', () => {
    for (const [category, columns] of Object.entries(points.byPairs)) {
      expect(columns).toHaveLength(points.pairBrackets.length)
      columns.forEach((col, i) => {
        expect(col).toHaveLength(points.pairBrackets[i] as number)
        expect(col[0]).toBe(Number(category.slice(1)))
      })
    }
  })

  it('les points ne remontent jamais quand le rang baisse', () => {
    const all = [
      ...Object.values(points.byPairs).flat(),
      ...Object.values(points.fixed).flatMap((t) => [t.men, t.women]),
    ]
    for (const table of all)
      for (let i = 1; i < table.length; i++)
        expect(table[i]).toBeLessThanOrEqual(table[i - 1] as number)
  })

  it('chaque couple catégorie × tranche × rang est servi par pointsFor', () => {
    let couples = 0
    for (const [category, columns] of Object.entries(points.byPairs))
      columns.forEach((col, i) => {
        const pairs = points.pairBrackets[i] as number
        col.forEach((value, r) => {
          expect(pointsFor(category, r + 1, { pairs })).toBe(value)
          couples++
        })
      })
    for (const [category, t] of Object.entries(points.fixed)) {
      t.men.forEach((value, r) => {
        expect(pointsFor(category, r + 1, { pairs: 64, gender: 'MEN' })).toBe(value)
        couples++
      })
      t.women.forEach((value, r) => {
        expect(pointsFor(category, r + 1, { pairs: 64, gender: 'WOMEN' })).toBe(value)
        couples++
      })
    }
    expect(couples).toBe(4 * (8 + 12 + 16 + 20 + 24 + 28 + 32) + 2 * 32 + 2 * 25 + 4 * 32)
  })
})

describe('pointsFor : valeurs relevées dans le guide (pages 24 à 29)', () => {
  it('P25, P50, P100, P250 selon le nombre de paires', () => {
    expect(pointsFor('P25', 4, { pairs: 6 })).toBe(9)
    expect(pointsFor('P25', 15, { pairs: 22 })).toBe(5)
    expect(pointsFor('P50', 9, { pairs: 18 })).toBe(18)
    expect(pointsFor('P100', 2, { pairs: 17 })).toBe(85)
    expect(pointsFor('P100', 8, { pairs: 16 })).toBe(30)
    expect(pointsFor('P250', 5, { pairs: 8 })).toBe(63)
    expect(pointsFor('P250', 32, { pairs: 32 })).toBe(8)
  })

  it('29 paires et plus : le rang 32 vaut pour tous les suivants', () => {
    expect(pointsFor('P100', 40, { pairs: 48 })).toBe(3)
    expect(pointsFor('P50', 33, { pairs: 33 })).toBe(2)
  })

  it('P500 et plus : barème unique, dames à part, mixtes au barème messieurs', () => {
    expect(pointsFor('P500', 6, { pairs: 32, gender: 'MEN' })).toBe(290)
    expect(pointsFor('P500', 6, { pairs: 32, gender: 'WOMEN' })).toBe(275)
    expect(pointsFor('P500', 6, { pairs: 32, gender: 'MIXED' })).toBe(290)
    expect(pointsFor('P1000', 25, { pairs: 40, gender: 'WOMEN' })).toBe(40)
    expect(pointsFor('P1000', 30, { pairs: 40, gender: 'WOMEN' })).toBe(40)
    expect(pointsFor('P2000', 9, { pairs: 32 })).toBe(900)
    expect(pointsFor('P3000', 32, { pairs: 48 })).toBe(90)
  })

  it('moins de 4 paires : non homologué, 0 point', () => {
    expect(pointsFor('P100', 1, { pairs: 3 })).toBe(0)
  })

  it('refuse un rang impossible ou une catégorie inconnue', () => {
    expect(() => pointsFor('P100', 9, { pairs: 8 })).toThrow()
    expect(() => pointsFor('P100', 0, { pairs: 8 })).toThrow()
    expect(() => pointsFor('P1500', 1, { pairs: 8 })).toThrow()
  })
})

describe('rangs partagés et barème complet', () => {
  it('ex aequo : le rang le moins favorable (4 poules de 4, les 3es classés 12es)', () => {
    expect(sharedRankPoints('P100', 9, 12, { pairs: 16 })).toBe(15)
    expect(sharedRankPoints('P100', 13, 16, { pairs: 16 })).toBe(1)
    expect(() => sharedRankPoints('P100', 12, 9, { pairs: 16 })).toThrow()
  })

  it('barème complet pour le calculateur', () => {
    expect(pointsTable('P25', { pairs: 8 })).toEqual([25, 20, 15, 9, 6, 4, 2, 1])
  })
})
