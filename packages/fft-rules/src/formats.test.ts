import { describe, expect, it } from 'vitest'
import { estimateDuration, suggestFormats } from './formats'

describe('suggestion de formule', () => {
  it('estimation : pistes en parallèle et repos entre deux matchs d’une même paire', () => {
    // 2 matchs indépendants sur 2 pistes : 60 min ; puis A rejoue après 30 min de repos
    expect(
      estimateDuration(
        [
          { a: 'A', b: 'B' },
          { a: 'C', b: 'D' },
        ],
        2,
        60,
        30,
      ),
    ).toBe(60)
    expect(
      estimateDuration(
        [
          { a: 'A', b: 'B' },
          { a: 'A', b: 'C' },
        ],
        2,
        60,
        30,
      ),
    ).toBe(150)
    expect(
      estimateDuration(
        [
          { a: 'A', b: 'B' },
          { a: 'C', b: 'D' },
        ],
        1,
        60,
        30,
      ),
    ).toBe(120)
  })

  it('16 paires, 4 pistes : TMC, TDL, poules, poules + final ; matchs garantis et tenue dans les horaires', () => {
    const list = suggestFormats({ teams: 16, courts: 4, windowMin: 10 * 60, matchFormat: 'D2' })
    const tmc = list.find((f) => f.kind === 'TMC')
    expect(tmc).toMatchObject({ matches: 32, minMatches: 4, meetsMinimum: true })
    expect(list.find((f) => f.kind === 'TDL')).toMatchObject({
      matches: 15,
      minMatches: 1,
      meetsMinimum: false,
    })
    expect(list.find((f) => f.kind === 'POOLS')).toMatchObject({ matches: 24, minMatches: 3 })
    expect(list.some((f) => f.kind === 'POOLS_TMC')).toBe(true)
    for (const f of list) expect(f.fits).toBe(f.durationMin <= 600)
    expect(list.find((f) => f.kind === 'TDL')?.durationMin).toBeLessThan(tmc?.durationMin ?? 0)
  })

  it('ne propose que des formules dont l’app génère le tableau', () => {
    for (let teams = 3; teams <= 64; teams++) {
      const list = suggestFormats({ teams, courts: 4, windowMin: 600, matchFormat: 'D2' })
      expect(list.length).toBeGreaterThan(0)
      for (const f of list) expect(['TMC', 'TDL', 'POOLS', 'POOLS_TMC']).toContain(f.kind)
    }
  })

  it('48 paires et 6 pistes en moins d’une seconde', () => {
    const t0 = performance.now()
    const list = suggestFormats({ teams: 48, courts: 6, windowMin: 12 * 60, matchFormat: 'D2' })
    expect(performance.now() - t0).toBeLessThan(1000)
    expect(list).toHaveLength(4)
  })
})
