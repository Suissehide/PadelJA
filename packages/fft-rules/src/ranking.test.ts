import { describe, expect, it } from 'vitest'
import { eliminationRange, finalRanking } from './ranking'

describe('classement final', () => {
  it('TDL : perdants d’un même tour au même rang partagé, points du rang le moins favorable', () => {
    expect([1, 2, 3, 5, 9].map(eliminationRange)).toEqual([1, 2, 4, 8, 16])
    const r = finalRanking({
      bracket: [
        { team: 'A', place: 1 },
        { team: 'B', place: 2 },
        { team: 'C', place: 3 },
        { team: 'D', place: 3 },
      ],
      elimination: true,
      pools: [],
      pairs: 4,
      category: 'P100',
    })
    expect(r.map((p) => [p.team, p.from, p.to])).toEqual([
      ['A', 1, 1],
      ['B', 2, 2],
      ['C', 3, 4],
      ['D', 3, 4],
    ])
    expect(r[2]?.points).toBe(r[3]?.points)
    expect(r[0]?.points).toBeGreaterThan(r[1]?.points ?? 0)
  })

  it('poules seules : même rang de poule = rang partagé entre poules', () => {
    const r = finalRanking({
      bracket: [],
      elimination: false,
      pools: [
        ['A', 'B', 'C'],
        ['D', 'E'],
      ],
      pairs: 5,
      category: 'P25',
    })
    expect(r.map((p) => [p.team, p.from, p.to])).toEqual([
      ['A', 1, 2],
      ['D', 1, 2],
      ['B', 3, 4],
      ['E', 3, 4],
      ['C', 5, 5],
    ])
  })

  it('poules + tableau : les paires du tableau d’abord, les autres derrière par rang de poule', () => {
    const r = finalRanking({
      bracket: [1, 2, 3, 4].map((place, i) => ({ team: 'ABCD'[i] as string, place })),
      elimination: false,
      pools: [
        ['A', 'C', 'E'],
        ['B', 'D', 'F'],
      ],
      pairs: 6,
      category: 'P100',
    })
    expect(r.slice(4).map((p) => [p.team, p.from, p.to])).toEqual([
      ['E', 5, 6],
      ['F', 5, 6],
    ])
  })
})
