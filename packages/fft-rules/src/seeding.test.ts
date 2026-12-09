import { describe, expect, it } from 'vitest'
import {
  bracketPlacement,
  entryOrder,
  playerWeight,
  poolPlacement,
  seedCount,
  teamWeight,
  weightDetail,
  womanInMenRanking,
} from './seeding'

const nc = { men: 13_026, women: 4_501 }

describe('poids des paires', () => {
  it('somme des classements, NC au rang indiqué, joueuse en épreuve Messieurs convertie', () => {
    expect(
      teamWeight(
        [
          { ranking: 120, sex: 'M' },
          { ranking: 340, sex: 'M' },
        ],
        'MEN',
        nc,
      ),
    ).toBe(460)
    expect(playerWeight({ ranking: null, sex: 'M' }, 'MEN', nc)).toBe(13_026)
    // Chapitre II 2026 : exemple du guide 23e → 1 023, bornes des tranches
    expect(womanInMenRanking(23)).toBe(1_023)
    expect(womanInMenRanking(10)).toBe(410)
    expect(womanInMenRanking(11)).toBe(1_011)
    expect(womanInMenRanking(100)).toBe(3_600)
    expect(womanInMenRanking(20_000)).toBe(110_000)
    expect(playerWeight({ ranking: 23, sex: 'F' }, 'MEN', nc)).toBe(1_023)
    expect(playerWeight({ ranking: null, sex: 'F' }, 'MEN', nc)).toBe(13_026)
    // Deux joueuses en épreuve Messieurs
    expect(
      weightDetail(
        [
          { ranking: 23, sex: 'F' },
          { ranking: null, sex: 'F' },
        ],
        'MEN',
        nc,
      ),
    ).toBe('23 (joueuse, +1\u202f000) + NC 13\u202f026 = 14\u202f049')
    // Mixte et Dames : classement de chacun dans le sien
    expect(playerWeight({ ranking: 23, sex: 'F' }, 'MIXED', nc)).toBe(23)
    expect(playerWeight({ ranking: null, sex: 'F' }, 'WOMEN', nc)).toBe(4_501)
  })

  it('ordre d’entrée : poids croissant, égalités tirées au sort de façon reproductible', () => {
    const teams = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, weight: i < 3 ? 500 : 100 + i }))
    const order = entryOrder(teams, 'graine-1').map((t) => t.id)
    expect(order.slice(0, 2)).toEqual(['d', 'e'])
    expect(order.slice(2).sort()).toEqual(['a', 'b', 'c'])
    expect(entryOrder(teams, 'graine-1').map((t) => t.id)).toEqual(order)
    const variants = new Set(
      Array.from({ length: 30 }, (_, i) =>
        entryOrder(teams, `g${i}`)
          .map((t) => t.id)
          .join(),
      ),
    )
    expect(variants.size).toBeGreaterThan(1)
  })
})

describe('têtes de série et tirage', () => {
  it('nombre de têtes de série', () => {
    expect(seedCount('POOLS', { pools: 4 })).toBe(4)
    expect(seedCount('QUALIFYING', { qualifiers: 4 })).toBe(4)
    expect(seedCount('FINAL', { entryRoundPlaces: 8 })).toBe(4)
    expect(seedCount('FINAL', { entryRoundPlaces: 32, teams: 12 })).toBe(6)
  })

  it('même graine = même tableau', () => {
    const ids = Array.from({ length: 16 }, (_, i) => i + 1)
    expect(bracketPlacement(ids, 16, 'x')).toEqual(bracketPlacement(ids, 16, 'x'))
    expect(bracketPlacement(ids, 16, 'x')).not.toEqual(bracketPlacement(ids, 16, 'y'))
  })

  it('propriété : les têtes de série ne se rencontrent jamais avant le tour prévu', () => {
    for (const size of [8, 16, 32, 64])
      for (let g = 0; g < 50; g++) {
        const ids = Array.from({ length: size }, (_, i) => i + 1)
        const draw = bracketPlacement(ids, size, `prop-${g}`)
        expect(draw[size - 1]).toBe(1)
        expect(draw[0]).toBe(2)
        // Les 2^k meilleures paires sont chacune dans une section différente de taille size / 2^k
        for (let k = 1; 2 ** k <= size / 2; k++) {
          const section = size / 2 ** k
          const sections = ids.slice(0, 2 ** k).map((id) => Math.floor(draw.indexOf(id) / section))
          expect(new Set(sections).size).toBe(2 ** k)
        }
      }
  })

  it('exempts face aux meilleures paires', () => {
    const draw = bracketPlacement([1, 2, 3, 4, 5, 6], 8, 'z')
    const opponent = (id: number) => draw[draw.indexOf(id) ^ 1]
    expect([opponent(1), opponent(2)]).toEqual([null, null])
    expect(draw.filter((t) => t === null)).toHaveLength(2)
  })

  it('poules : serpentin et répartition par rang, une tête de série par poule', () => {
    const ids = Array.from({ length: 16 }, (_, i) => i + 1)
    expect(poolPlacement(ids, 4, 'serpentine', 's').map((p) => p.join(' '))).toEqual([
      '1 8 9 16',
      '2 7 10 15',
      '3 6 11 14',
      '4 5 12 13',
    ])
    const byRank = poolPlacement(ids, 4, 'byRank', 's')
    expect(byRank.map((p) => p[0]).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([1, 2, 3, 4])
    expect(byRank.every((p) => p.length === 4 && (p[1] ?? 0) >= 5 && (p[1] ?? 0) <= 8)).toBe(true)
  })
})

describe('zones des têtes de série (PJA-88)', () => {
  it('TS1-2 aux extrémités, TS3-4 aux bords des moitiés', async () => {
    const { seedLevel, slotLevel } = await import('./seeding')
    expect([0, 1, 2, 3, 4, 7].map((r) => seedLevel(16, r))).toEqual([0, 0, 1, 1, 2, 2])
    expect(slotLevel(16, 0)).toBe(0)
    expect(slotLevel(16, 15)).toBe(0)
    expect(slotLevel(16, 7)).toBe(1)
    expect(slotLevel(16, 8)).toBe(1)
    expect(slotLevel(16, 1)).toBe(3)
  })
})

describe('poules par tirage au sort (PJA-117)', () => {
  it('une tête de série par poule, le reste tiré, tailles équilibrées, reproductible', () => {
    const ids = Array.from({ length: 14 }, (_, i) => `p${i + 1}`)
    const pools = poolPlacement(ids, 4, 'draw', 's')
    expect(pools.map((p) => p[0])).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(pools.map((p) => p.length).sort()).toEqual([3, 3, 4, 4])
    expect(poolPlacement(ids, 4, 'draw', 's')).toEqual(pools)
  })
})
