import { describe, expect, it } from 'vitest'
import { pointsFor } from './points'
import { accessibleCategories, placesForPoints } from './simulators'

describe('simulateurs (PJA-102)', () => {
  it('catégories accessibles selon le top N interdit', () => {
    expect(
      accessibleCategories('MEN', [
        { sex: 'M', ranking: null },
        { sex: 'M', ranking: null },
      ]),
    ).toContain('P25')
    // 2 500e : interdit en P25 à P100 (top 5 000), autorisé dès P250
    const men = accessibleCategories('MEN', [
      { sex: 'M', ranking: 2500 },
      { sex: 'M', ranking: 40000 },
    ])
    expect(men[0]).toBe('P250')
    // Top N inclus : le 5 000e est interdit en P100, le 5 001e passe (guide de juillet 2026)
    const open = (sex: 'M' | 'F', ranking: number, category: string) =>
      accessibleCategories(sex === 'M' ? 'MEN' : 'WOMEN', [{ sex, ranking }]).includes(category)
    expect([open('M', 5000, 'P100'), open('M', 5001, 'P100')]).toEqual([false, true])
    expect([open('F', 500, 'P100'), open('F', 501, 'P100')]).toEqual([false, true])
    expect([open('M', 1000, 'P250'), open('M', 1001, 'P250')]).toEqual([false, true])
    // Mixte : chacun dans son classement, pas de limite en P250 mixte
    const mixed = accessibleCategories('MIXED', [
      { sex: 'F', ranking: 50 },
      { sex: 'M', ranking: 50000 },
    ])
    expect(mixed).toContain('P250')
    expect(mixed).not.toContain('P100')
    expect(accessibleCategories('WOMEN', [{ sex: 'F', ranking: 50 }])).not.toContain('P250')
  })
  it('place suffisante pour les points manquants', () => {
    const opts = placesForPoints(30, { pairs: 16 })
    for (const o of opts) {
      expect(o.points).toBeGreaterThanOrEqual(30)
      expect(pointsFor(o.category, o.place, { pairs: 16 })).toBe(o.points)
      if (o.place < 16) expect(pointsFor(o.category, o.place + 1, { pairs: 16 })).toBeLessThan(30)
    }
    expect(placesForPoints(1e9, { pairs: 16 })).toEqual([])
  })
})
